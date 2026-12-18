# PitchDeck AI

**Turn unstructured startup pitch deck PDFs into structured, searchable, and verifiable business intelligence.**

PitchDeck AI is a full-stack financial due-diligence platform for investors, analysts, and founders. Upload any pitch deck PDF to automatically extract revenue, user, funding, and financial metrics with exact slide citations, detect cross-slide numerical contradictions deterministically, query slides via Hybrid RAG, and share a live interactive dashboard link with clients.

> **Hosting & Availability Notice:** This live deployment (`https://pd.inducodes.tech`) is hosted directly on a personal laptop and exposed via **Cloudflare Tunnel**. Because it runs on local hardware rather than a 24/7 cloud server, the public URL may occasionally be offline when the laptop is shut down, sleeping, or disconnected. Apologies for any inconvenience!

---

## Product Demo Video

Watch the 1-minute 1080p walkthrough narrated with **Kokoro-82M**:

<video src="sample/pitchdeck_ai_promo.mp4" controls width="100%"></video>

> Direct file link: [sample/pitchdeck_ai_promo.mp4](sample/pitchdeck_ai_promo.mp4)

---

## Key Capabilities

- **Instant PDF Ingestion & Chunking**: Extracts text slide-by-slide using **PyMuPDF** with **pdfplumber** fallback, preserving financial symbols, currencies, and exact page numbers across 800-token chunks (120-token overlap).
- **Persistent Vector Storage (ChromaDB)**: Generates local `all-MiniLM-L6-v2` embeddings and stores chunks in persistent ChromaDB collections with strict `document_id` filtering and clean deletion.
- **Hybrid Search (Semantic + BM25 + RRF)**: Combines ChromaDB cosine similarity with `rank_bm25` keyword retrieval using Reciprocal Rank Fusion (RRF) for high-precision financial retrieval.
- **Structured AI Extraction (Groq)**: Uses configurable Groq models (`openai/gpt-oss-120b` by default) with strict JSON outputs and Pydantic schema validation. Missing numeric values remain `null`—never fabricated.
- **Deterministic Consistency Detection Engine**: Compares equivalent metrics across slides, normalizes currencies/units/periods, separates monthly vs. annual figures and actuals vs. projections, and flags contradictions with slide evidence and severity levels.
- **Grounded AI Document Assistant**: Conversational RAG Q&A that answers strictly from retrieved slide chunks with clickable slide citations.
- **Shareable Client Dashboard (`/share/[id]`)**: Clean, full-screen interactive dashboard with animated KPIs, Recharts visualizations, conflict audits, JSON/CSV report exports, and persistent browser `localStorage` caching.
- **Local Voice Narration (Kokoro-82M)**: Built-in `kokoro-onnx` text-to-speech endpoint (`POST /api/voiceover`) powering the interactive 3D walkthrough and promo video generator.

---

## System Architecture

```mermaid
flowchart LR
    A["Startup Pitch Deck PDF"] --> B["FastAPI /api/documents/upload"]
    B --> C["PyMuPDF + pdfplumber Extractor"]
    C --> D["Token Chunker (800 / 120 overlap)"]
    D --> E["SentenceTransformers (all-MiniLM-L6-v2)"]
    E --> F["ChromaDB Persistent Store"]
    F --> G["Hybrid Search: Semantic + BM25 + RRF"]
    G --> H["Groq LLM Structured JSON Extraction"]
    H --> I["Deterministic Consistency Checker"]
    I --> J["Next.js Dashboard & /share/[id]"]
```

### How It Works End-to-End
1. **Upload & Index**: The user drops a PDF on `/` and confirms analysis. FastAPI validates the file header (`%PDF`) and size, extracts page text, chunks it with page metadata, embeds it with `all-MiniLM-L6-v2`, and persists vectors in ChromaDB.
2. **Hybrid Retrieval & Extraction**: Key financial queries run through both ChromaDB semantic search and BM25 keyword search, fused via RRF. Deduplicated slide context is sent to Groq to populate validated Pydantic schemas (`CompanyInfo`, `RevenueMetric`, `UserMetric`, `FundingRequirement`, `GrowthClaim`, `FinancialMetric`, `MissingInfoItem`).
3. **Deterministic Audit**: A pure-Python `ConsistencyChecker` compares comparable metrics across slides, ignoring valid differences (e.g., MRR vs. ARR, 2025 actuals vs. 2026E projections) and flagging genuine contradictions.
4. **Client Sharing & Caching**: Results are stored on disk, cached in the browser's `localStorage`, and served on a dedicated `/share/<document_id>` client dashboard URL. Next.js proxies `/api/*` directly to FastAPI so a single Cloudflare Tunnel exposes both UI and API safely.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Recharts, Framer Motion, Lucide Icons |
| **Backend** | Python 3.13, FastAPI, Pydantic, PyMuPDF (`fitz`), `pdfplumber` |
| **AI & Retrieval** | Groq API (`openai/gpt-oss-120b`), ChromaDB (persistent), Sentence Transformers (`all-MiniLM-L6-v2`), `rank-bm25`, RRF |
| **Voice & Media** | Kokoro-82M (`kokoro-onnx`), `soundfile`, Pillow, FFmpeg |

---

## Project Structure

```text
pitchdeck-ai/
├── frontend/
│   ├── app/
│   │   ├── page.tsx                  # Upload & Pitch Links Hub
│   │   ├── share/[id]/page.tsx       # Shareable Client Dashboard
│   │   ├── analysis/page.tsx         # Detailed 9-section Analysis View
│   │   ├── inconsistencies/page.tsx  # Contradiction Audit View
│   │   ├── assistant/page.tsx        # Standalone RAG Assistant
│   │   └── reports/page.tsx          # JSON & CSV Report Exports
│   ├── components/
│   │   ├── AppShell.tsx              # Full-screen shell & watermark
│   │   ├── DeckDashboard.tsx         # Animated bento intelligence dashboard
│   │   ├── ProductTour3D.tsx         # Interactive 3D walkthrough + voice
│   │   ├── Charts.tsx                # Recharts revenue & user charts
│   │   ├── FormattedText.tsx         # Markdown bold & list renderer
│   │   └── AnimatedNumber.tsx        # Smooth KPI count-up animation
│   ├── lib/
│   │   ├── api.ts                    # Same-origin /api client
│   │   ├── cache.ts                  # Persistent localStorage workspace cache
│   │   └── utils.ts                  # Formatting helpers
│   └── types/pitchdeck.ts            # TypeScript interfaces
├── backend/
│   ├── app/
│   │   ├── main.py                   # FastAPI application factory
│   │   ├── api/routes.py             # REST API & /api/voiceover endpoints
│   │   ├── core/                     # Settings & structured logging
│   │   ├── schemas/                  # Pydantic extraction & API models
│   │   └── services/
│   │       ├── pdf_extractor.py      # PyMuPDF + pdfplumber extraction
│   │       ├── text_chunker.py       # 800-token chunker with overlap
│   │       ├── embedding_service.py  # all-MiniLM-L6-v2 local embeddings
│   │       ├── vector_store.py       # Persistent ChromaDB operations
│   │       ├── keyword_search.py     # BM25 keyword retrieval
│   │       ├── hybrid_search.py      # Reciprocal Rank Fusion (RRF)
│   │       ├── groq_service.py       # Groq structured JSON & RAG Q&A
│   │       ├── extraction_service.py # Context builder + extraction
│   │       ├── consistency_checker.py# Deterministic contradiction engine
│   │       ├── report_service.py     # JSON & CSV report generator
│   │       └── voice_service.py      # Kokoro-82M ONNX TTS service
│   ├── tests/                        # Pytest unit & API integration tests
│   └── requirements.txt
├── sample/
│   ├── generate_sample_deck.py       # Sample 12-slide PDF generator
│   ├── verify_sample.py              # End-to-end verification script
│   ├── create_promo_video.py         # 1080p Kokoro-82M promo video renderer
│   ├── sample_pitch_deck.pdf         # Sample deck with deliberate conflicts
│   ├── sample_output.json            # Verified structured analysis output
│   └── pitchdeck_ai_promo.mp4        # Rendered 1080p SaaS promo video
├── start.ps1 / start.bat             # One-command dual-server launcher
├── .env.example
└── .gitignore
```

---

## Installation & Setup

### 1. Environment Variables

Copy `.env.example` to `backend/.env` and configure your keys:

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-120b
EMBEDDING_MODEL=all-MiniLM-L6-v2
CHROMA_PERSIST_DIR=./data/chromadb
UPLOAD_DIR=./data/uploads
ANALYSIS_DIR=./data/analyses
MAX_FILE_SIZE_MB=25
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Optional: Local Kokoro-82M ONNX paths for /api/voiceover
KOKORO_MODEL_PATH=./data/models/kokoro-v1.0.onnx
KOKORO_VOICES_PATH=./data/models/voices-v1.0.bin
```

> **Security:** Never commit `.env` files or expose `GROQ_API_KEY` to the frontend.

### 2. Backend Setup

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run build
```

### 4. One-Command Startup (Backend + Frontend)

From the repository root on Windows:

```powershell
.\start.ps1
```

Or run `start.bat`. This launches:
- **Frontend**: `http://localhost:3000`
- **Backend API & Docs**: `http://localhost:8000/docs`

### 5. Public Sharing via Cloudflare Tunnel (Optional)

Next.js automatically proxies `/api/:path*` to `http://127.0.0.1:8000/api/:path*` (configured in `frontend/next.config.ts`). You only need **one** Cloudflare Tunnel public hostname pointing to `http://127.0.0.1:3000`, keeping the FastAPI backend private on localhost.

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check, Groq & embedding model status |
| `POST` | `/api/documents/upload` | Upload, validate, extract, chunk, and index PDF in ChromaDB |
| `POST` | `/api/documents/{document_id}/analyze` | Run hybrid retrieval, Groq extraction, and consistency audit |
| `GET` | `/api/documents` | List uploaded documents and summary counts |
| `GET` | `/api/documents/{document_id}` | Get document metadata and full analysis |
| `GET` | `/api/documents/{document_id}/pdf` | Stream original uploaded PDF |
| `GET` | `/api/documents/{document_id}/metrics` | Get extracted company, revenue, user, and financial metrics |
| `GET` | `/api/documents/{document_id}/inconsistencies` | Get flagged numerical contradictions |
| `POST` | `/api/documents/{document_id}/chat` | Ask grounded questions via Hybrid RAG |
| `GET` | `/api/documents/{document_id}/export?format=json\|csv` | Download structured analysis report |
| `DELETE` | `/api/documents/{document_id}` | Delete document files and ChromaDB vector records |
| `POST` | `/api/voiceover` | Synthesize narration audio (`audio/wav`) via Kokoro-82M |

---

## Testing & Verification

Run the backend test suite:

```bash
cd backend
.venv\Scripts\pytest.exe -v
```

Verify the sample pipeline or regenerate the 1080p promo video:

```bash
backend\.venv\Scripts\python.exe sample\verify_sample.py
backend\.venv\Scripts\python.exe sample\create_promo_video.py
```

---

## Known Limitations

- **Scanned / Image-Only PDFs**: Without an embedded text layer, PyMuPDF and `pdfplumber` cannot extract text (the API returns a `422` error rather than fabricating data).
- **Groq API Key**: Document indexing, ChromaDB storage, BM25 retrieval, and deterministic consistency checks run locally; live LLM extraction and RAG chat require a valid `GROQ_API_KEY`.
- **Local Voiceover**: `POST /api/voiceover` requires `kokoro-v1.0.onnx` and `voices-v1.0.bin` configured via `KOKORO_MODEL_PATH` and `KOKORO_VOICES_PATH`.
- **Self-Hosted Availability**: The public Cloudflare Tunnel (`pd.inducodes.tech`) routes to a personal laptop, so uptime depends on the host machine being powered on and connected.
