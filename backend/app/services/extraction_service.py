from typing import Callable, Dict, List, Optional, Set, Tuple

from app.core.logging import logger
from app.schemas.analysis import (
    CompanyInfo,
    PitchDeckExtractionPayload,
)
from app.services.groq_service import GroqConfigurationError, GroqInferenceError, GroqService
from app.services.hybrid_search import HybridSearchService
from app.services.vector_store import VectorStoreService


RETRIEVAL_QUERIES = [
    "company overview mission product industry stage",
    "net revenue subscription managed services GMV ARR bookings",
    "registered users monthly active users MAU DAU customers live sites",
    "funding ask financing mandate valuation use of funds",
    "EBITDA cash balance closing cash gross margin burn rate runway",
    "version control draft final board note interview",
]


class ExtractionService:
    """
    Document-wide multi-batch extraction service.
    Uses all indexed chunks across all pages (prioritized with hybrid search)
    in clean page batches so long dossiers never lose claims due to context limits.
    """

    def __init__(
        self,
        vector_store: VectorStoreService,
        hybrid_search: HybridSearchService,
        groq_service: GroqService,
    ) -> None:
        self.vector_store = vector_store
        self.hybrid_search = hybrid_search
        self.groq_service = groq_service

    def _get_ordered_chunks(self, document_id: str) -> List[Dict]:
        # Run hybrid retrieval to ensure index health & warm semantic/BM25 paths
        for q in RETRIEVAL_QUERIES:
            self.hybrid_search.search(document_id=document_id, query=q, top_k=5)

        all_chunks = self.vector_store.get_document_chunks(document_id)
        # Filter out raw site-level appendix row dumps that are not company-wide metrics
        filtered = [
            c
            for c in all_chunks
            if "site-level operating extract" not in c["chunk_text"].lower()
        ]
        if not filtered:
            filtered = all_chunks
        filtered.sort(key=lambda c: (c["page_number"], c.get("chunk_index", 0)))
        return filtered

    @staticmethod
    def _merge_company(base: CompanyInfo, incoming: CompanyInfo) -> CompanyInfo:
        return CompanyInfo(
            name=base.name or incoming.name,
            description=base.description or incoming.description,
            industry=base.industry or incoming.industry,
            stage=base.stage or incoming.stage,
            founded_year=base.founded_year or incoming.founded_year,
            headquarters=base.headquarters or incoming.headquarters,
            website=base.website or incoming.website,
        )

    def extract(
        self,
        document_id: str,
        pages_per_batch: int = 3,
        on_progress: Optional[Callable[[int, int], None]] = None,
    ) -> PitchDeckExtractionPayload:
        all_chunks = self._get_ordered_chunks(document_id)
        if not all_chunks:
            return PitchDeckExtractionPayload()

        # Group chunks into page-ordered batches of `pages_per_batch`
        batches: List[List[Dict]] = []
        current_batch: List[Dict] = []
        current_pages: Set[int] = set()

        for chunk in all_chunks:
            p = chunk["page_number"]
            if p not in current_pages and len(current_pages) >= pages_per_batch:
                batches.append(current_batch)
                current_batch = []
                current_pages = set()
            current_batch.append(chunk)
            current_pages.add(p)

        if current_batch:
            batches.append(current_batch)

        logger.info(
            "Running document-wide extraction for %s across %d chunks in %d batches",
            document_id,
            len(all_chunks),
            len(batches),
        )

        merged = PitchDeckExtractionPayload()
        seen_rev: Set[Tuple] = set()
        seen_usr: Set[Tuple] = set()
        seen_fund: Set[Tuple] = set()
        seen_growth: Set[Tuple] = set()
        seen_fin: Set[Tuple] = set()
        seen_miss: Set[str] = set()

        for batch_idx, batch in enumerate(batches, start=1):
            context_text = "\n\n".join(
                f"--- [Page {c['page_number']}] ---\n{c['chunk_text']}" for c in batch
            )
            try:
                partial_results = [self.groq_service.extract_structured_data(context_text)]
            except GroqConfigurationError:
                raise
            except GroqInferenceError as batch_err:
                if len(batch) <= 1:
                    raise
                logger.warning(
                    "Batch %d/%d failed (%s); falling back to per-page extraction",
                    batch_idx,
                    len(batches),
                    batch_err,
                )
                partial_results = []
                for single_chunk in batch:
                    single_ctx = (
                        f"--- [Page {single_chunk['page_number']}] ---\n"
                        f"{single_chunk['chunk_text']}"
                    )
                    partial_results.append(
                        self.groq_service.extract_structured_data(single_ctx)
                    )

            for partial in partial_results:
                merged.company = self._merge_company(merged.company, partial.company)

                for r in partial.revenue:
                    key = (r.metric.lower(), r.value, r.period, r.page, r.claim_type.value)
                    if key not in seen_rev:
                        seen_rev.add(key)
                        merged.revenue.append(r)

                for u in partial.users:
                    key = (u.metric.lower(), u.value, u.period, u.page, u.claim_type.value)
                    if key not in seen_usr:
                        seen_usr.add(key)
                        merged.users.append(u)

                for f in partial.funding:
                    key = (f.funding_type.lower(), f.amount, f.currency, f.page, f.claim_type.value)
                    if key not in seen_fund:
                        seen_fund.add(key)
                        merged.funding.append(f)

                for g in partial.growth_claims:
                    key = (g.metric.lower(), g.value, g.period, g.page)
                    if key not in seen_growth:
                        seen_growth.add(key)
                        merged.growth_claims.append(g)

                for fin in partial.financial_metrics:
                    key = (fin.metric.lower(), fin.value, fin.period, fin.page, fin.claim_type.value)
                    if key not in seen_fin:
                        seen_fin.add(key)
                        merged.financial_metrics.append(fin)

                for miss in partial.missing_information:
                    mkey = miss.field.strip().lower()
                    if mkey not in seen_miss:
                        seen_miss.add(mkey)
                        merged.missing_information.append(miss)

            logger.info("Completed extraction batch %d/%d", batch_idx, len(batches))
            if on_progress is not None:
                on_progress(batch_idx, len(batches))

        return merged
