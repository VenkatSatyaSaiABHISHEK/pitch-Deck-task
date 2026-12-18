import json
import time
from typing import Any, Dict, List, Optional

from groq import Groq

from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.analysis import PitchDeckExtractionPayload


class GroqConfigurationError(Exception):
    """Raised when GROQ_API_KEY is missing or invalid."""


class GroqInferenceError(Exception):
    """Raised when Groq API call or JSON parsing fails."""


EXTRACTION_SYSTEM_PROMPT = """You are a senior financial due-diligence analyst extracting structured, verifiable business intelligence from startup pitch decks and investor dossiers.

CRITICAL RULES:
1. Extract ONLY facts explicitly stated in the provided slide excerpts. Never fabricate or extrapolate numbers.
2. Never convert missing numbers into 0; use null if a numeric value is not explicitly stated.
3. NEVER truncate decimals or drop units (e.g. 18.40 Cr must have value: 18.4, unit: "Cr", original_value: "₹18.40 Cr").
4. Extract EVERY occurrence of key metrics across ALL pages in this batch—do NOT skip repeated, conflicting, draft, preliminary, or superseded figures! We need every competing claim preserved with its page number, period, scope, source_date, and claim_type.
5. Target metrics to extract thoroughly (company-wide / portfolio-level metrics ONLY—skip individual customer/site appendix rows like AS-0101 or C-001):
   - Revenue: Net revenue, Subscription revenue, Managed services revenue, GMV (gross merchandise / energy value), ARR, Bookings.
   - Users & Footprint: Registered users, Monthly active users (MAU), Daily active users (DAU), Customers / paying customers, Live sites (including commissioning-site variants with scope!).
   - Funding: EVERY fundraising / financing / board mandate / teaser / interview amount MUST be placed in the `funding` array (e.g. ₹32 Cr, ₹30 Cr, ₹25 Cr, USD 3.6M, valuation, use of funds).
   - Financials: EBITDA, Cash balance (opening/closing cash, restricted deposits), Gross margin, Burn rate, Runway MUST be placed in `financial_metrics`.
6. Currency & PDF font note: In some PDFs, the Indian Rupee symbol (₹) is extracted as 'I' immediately before digits (e.g., "I18.40 Cr", "I30 Cr", "I2.62 Cr"). Treat "I<number> Cr/L" as currency "INR".
7. Distinguish claim_type carefully:
   - "actual" for reported historical/audited figures
   - "forecast" for future projections (e.g. FY2027E–FY2030E)
   - "target" for goals, SOM, or fundraising asks
   - "preliminary" for preliminary close / draft / unverified figures
   - "superseded" for explicitly replaced draft figures (e.g. in version control or board notes)
   - "unknown" if unclear
8. Capture `scope` when relevant (e.g. "live_only", "includes_commissioning", "includes_restricted_deposits", "gross", "net", "top_10_customers", "company_wide") and `source_date` if stated (e.g. "2026-05-12", "2026-11-18", "2026-12-02").
9. Return strictly valid JSON matching this structure:
{
  "company": {
    "name": string|null,
    "description": string|null,
    "industry": string|null,
    "stage": string|null,
    "founded_year": int|null,
    "headquarters": string|null,
    "website": string|null
  },
  "revenue": [
    {
      "metric": string,
      "original_label": string|null,
      "original_value": string|null,
      "value": number|null,
      "currency": string|null,
      "unit": string|null,
      "period": string|null,
      "scope": string|null,
      "source_date": string|null,
      "claim_type": "actual"|"forecast"|"target"|"preliminary"|"superseded"|"unknown",
      "page": int,
      "evidence": string,
      "confidence": "high"|"medium"|"low"|"unverified"
    }
  ],
  "users": [
    {
      "metric": string,
      "original_label": string|null,
      "original_value": string|null,
      "value": number|null,
      "unit": string|null,
      "period": string|null,
      "scope": string|null,
      "source_date": string|null,
      "claim_type": "actual"|"forecast"|"target"|"preliminary"|"superseded"|"unknown",
      "page": int,
      "evidence": string,
      "confidence": "high"|"medium"|"low"|"unverified"
    }
  ],
  "funding": [
    {
      "amount": number|null,
      "original_value": string|null,
      "currency": string|null,
      "unit": string|null,
      "funding_type": string,
      "valuation": number|null,
      "use_of_funds": string|null,
      "period": string|null,
      "scope": string|null,
      "source_date": string|null,
      "claim_type": "actual"|"forecast"|"target"|"preliminary"|"superseded"|"unknown",
      "page": int,
      "evidence": string,
      "confidence": "high"|"medium"|"low"|"unverified"
    }
  ],
  "growth_claims": [
    {
      "metric": string,
      "original_value": string|null,
      "value": number|null,
      "unit": string|null,
      "period": string|null,
      "scope": string|null,
      "source_date": string|null,
      "claim_type": "actual"|"forecast"|"target"|"preliminary"|"superseded"|"unknown",
      "page": int,
      "evidence": string,
      "confidence": "high"|"medium"|"low"|"unverified"
    }
  ],
  "financial_metrics": [
    {
      "metric": string,
      "original_label": string|null,
      "original_value": string|null,
      "value": number|null,
      "currency": string|null,
      "unit": string|null,
      "period": string|null,
      "scope": string|null,
      "source_date": string|null,
      "claim_type": "actual"|"forecast"|"target"|"preliminary"|"superseded"|"unknown",
      "page": int,
      "evidence": string,
      "confidence": "high"|"medium"|"low"|"unverified"
    }
  ],
  "missing_information": [
    {
      "field": string,
      "category": string,
      "importance": "high"|"medium"|"low",
      "reason": string
    }
  ]
}"""


RAG_SYSTEM_PROMPT = """You are PitchDeck AI's document analyst assistant.
Answer the user's question using ONLY the provided pitch deck excerpts.
- Always cite page numbers like (Page 4) when referencing facts or metrics.
- Distinguish actual reported figures from forecasts, preliminary drafts, or superseded values.
- Preserve exact units and decimals (e.g., ₹18.40 Cr, 31,500 MAU).
- If the provided excerpts do not contain enough information to answer, clearly state that the information was not found in the uploaded document.
- Never invent numbers or assumptions."""


class GroqService:
    """Wrapper around the Groq SDK for structured extraction and grounded RAG Q&A."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
    ) -> None:
        settings = get_settings()
        self.api_key = (api_key if api_key is not None else settings.groq_api_key).strip()
        self.model = model or settings.groq_model

    def _get_client(self) -> Groq:
        if not self.api_key or self.api_key == "your_groq_api_key_here":
            raise GroqConfigurationError(
                "GROQ_API_KEY is not configured. Set GROQ_API_KEY in backend/.env to run AI analysis."
            )
        return Groq(api_key=self.api_key)

    def _parse_json_content(self, raw_content: str) -> PitchDeckExtractionPayload:
        cleaned = raw_content.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.strip("`")
            if cleaned.startswith("json"):
                cleaned = cleaned[4:].strip()
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
        parsed = json.loads(cleaned)
        return PitchDeckExtractionPayload.model_validate(parsed)

    def extract_structured_data(self, context_text: str) -> PitchDeckExtractionPayload:
        client = self._get_client()
        messages = [
            {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    "Extract ALL structured company, revenue, user/footprint, funding, growth, "
                    "financial, and missing information claims from these pitch deck pages. "
                    "Return ONLY valid JSON.\n\n"
                    f"{context_text}"
                ),
            },
        ]
        try:
            response = client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.05,
                max_tokens=3000,
                response_format={"type": "json_object"},
            )
            return self._parse_json_content(response.choices[0].message.content or "{}")
        except GroqConfigurationError:
            raise
        except Exception as exc:
            err_str = str(exc)
            if "json_validate_failed" in err_str or "rate_limit_exceeded" in err_str or "413" in err_str or "429" in err_str:
                logger.warning("Groq extraction retrying (%s)", err_str[:120])
                time.sleep(4)
                try:
                    response = client.chat.completions.create(
                        model=self.model,
                        messages=messages,
                        temperature=0.05,
                        max_tokens=3000,
                    )
                    return self._parse_json_content(response.choices[0].message.content or "{}")
                except Exception as retry_exc:
                    logger.error("Groq extraction retry failed: %s", retry_exc)
                    raise GroqInferenceError(f"Groq structured extraction failed: {retry_exc}") from retry_exc
            logger.error("Groq extraction failed: %s", exc)
            raise GroqInferenceError(f"Groq structured extraction failed: {exc}") from exc

    def answer_question(self, question: str, chunks: List[Dict[str, Any]]) -> str:
        client = self._get_client()
        if not chunks:
            return "No relevant text was found in the uploaded document to answer this question."

        formatted_context = "\n\n".join(
            f"[Page {c['page_number']}]\n{c['chunk_text']}" for c in chunks
        )
        try:
            response = client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": RAG_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": (
                            f"Document Excerpts:\n{formatted_context}\n\n"
                            f"Question: {question}"
                        ),
                    },
                ],
                temperature=0.15,
            )
            return (response.choices[0].message.content or "").strip()
        except GroqConfigurationError:
            raise
        except Exception as exc:
            logger.error("Groq Q&A failed: %s", exc)
            raise GroqInferenceError(f"Groq Q&A failed: {exc}") from exc
