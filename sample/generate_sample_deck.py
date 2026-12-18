"""Generate sample/sample_pitch_deck.pdf with realistic metrics and deliberate conflicts."""

from pathlib import Path
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


SLIDES = [
    (
        "Veltrix Cloud — Startup Pitch Deck",
        [
            "Autonomous Cloud & Kubernetes Cost Intelligence",
            "Stage: Seed+ | Industry: B2B FinOps SaaS",
            "Website: https://veltrixcloud.example.com | San Francisco, CA",
        ],
    ),
    (
        "Company Overview",
        [
            "Founded in 2023, Veltrix Cloud helps mid-market engineering teams eliminate",
            "wasted AWS and GCP spend through automated workload right-sizing.",
            "Headquartered in San Francisco, CA with 14 full-time employees.",
        ],
    ),
    (
        "The Problem & Our Solution",
        [
            "Engineering organizations over-provision Kubernetes clusters by 35% on average.",
            "Veltrix Cloud deploys a zero-config eBPF agent that predicts CPU/memory",
            "demand and safely reclaims idle cloud capacity in real time.",
        ],
    ),
    (
        "Traction & Revenue",
        [
            "2025 Annual revenue reached $500,000 USD across 42 paying enterprise customers.",
            "Monthly recurring revenue (MRR) in December 2025 stood at $45,000 USD.",
            "Average contract value (ACV) is $12,000 USD per year.",
        ],
    ),
    (
        "User Adoption",
        [
            "Monthly Active Users (MAU): 25,000 engineers monitoring clusters in Q4 2025.",
            "Daily Active Users (DAU): 6,400 active platform operators.",
        ],
    ),
    (
        "Growth & Retention",
        [
            "YoY Revenue Growth: 185% in 2025 compared to 2024.",
            "Net Dollar Retention (NDR): 124% across annual cohorts.",
        ],
    ),
    (
        "Unit Economics & Financial Health",
        [
            "Gross Margin: 82% in 2025.",
            "Monthly Burn Rate: $65,000 USD.",
            "Current Runway: 18 months as of Q4 2025.",
        ],
    ),
    (
        "Product Engagement Breakdown",
        [
            "Platform telemetry shows 18,000 Monthly Active Users (MAU) in Q4 2025.",
            "Median customer saves 28% on monthly Kubernetes infrastructure spend.",
        ],
    ),
    (
        "Historical Financial Summary",
        [
            "2025 Annual revenue: $300,000 USD (unaudited management summary).",
            "Operating expenses totaled $780,000 USD in 2025.",
        ],
    ),
    (
        "2026 Financial Projections",
        [
            "Projected 2026 Annual revenue (2026E): $1,800,000 USD.",
            "Target paying customers by Q4 2026: 120 enterprise accounts.",
        ],
    ),
    (
        "Funding Ask & Use of Funds",
        [
            "Funding Ask: Raising $2,000,000 USD Seed+ Round.",
            "Pre-money valuation: $14,000,000 USD.",
            "Use of funds: 55% Engineering, 30% Go-To-Market, 15% Cloud Infrastructure.",
        ],
    ),
    (
        "Thank You",
        [
            "Contact: founders@veltrixcloud.example.com",
            "Veltrix Cloud Inc. — Confidential Investor Presentation",
        ],
    ),
]


def build_sample_pdf(output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(output_path), pagesize=letter)
    width, height = letter

    for idx, (title, lines) in enumerate(SLIDES, start=1):
        c.setFont("Helvetica-Bold", 18)
        c.drawString(64, height - 80, title)

        c.setFont("Helvetica", 10)
        c.drawString(width - 100, 40, f"Slide {idx}")

        c.setFont("Helvetica", 12)
        y = height - 130
        for line in lines:
            c.drawString(64, y, line)
            y -= 24

        c.showPage()

    c.save()


if __name__ == "__main__":
    target = Path(__file__).resolve().parent / "sample_pitch_deck.pdf"
    build_sample_pdf(target)
    print(f"Generated {target}")
