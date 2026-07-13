---
last_updated: 2026-05-15T13:55:56Z
status: active
---

# Project Context

## Project Overview
QaydReady — a Qayd/XBRL filing preparation workspace for Kuwait accounting firms. Product rebranded from InvoiceIQ. Backend/authenticated app still handles invoices + IFRS financial statements, but the public landing page positions the product as a filing-preparation tool focused on the 18 required XBRL fields and the January 2027 Qayd mandate.

Tech: React + TypeScript + Vite + Tailwind + shadcn/ui frontend; FastAPI + PostgreSQL backend; Mistral AI for extraction.

## Key Decisions
| Date | Decision | By | Rationale |
|------|----------|-----|-----------|
| 2026-07-13 | Landing page rebrand to QaydReady (9 sections) | Alex | Product no longer positioned as invoice tool; Qayd/XBRL filing prep focus per spec |
| 2026-07-13 | Hero readiness card uses 18/18 required fields (not /100) | Alex | Spec removed /100 scoring from public landing; app internals unchanged |
| 2026-07-13 | Pricing split: firm block (no price) + single-filing (KWD 199, Coming Soon) | Alex | Replaces old KWD 200 platform + KWD 33/user model |
| 2026-07-13 | Landing scope only — authenticated app unchanged | Alex | Explicit TL instruction: dashboards/invoice tables/FS module remain |

## Constraints
- Design system unchanged: navy `#1B2A4A`, gold `#C9A84C`, deep red `#8B2E2E` (warnings only), off-white `#F8F7F4`.
- Fonts: Playfair Display (headings), Inter (body), Cairo (Arabic).
- Full EN/AR translations with RTL support on every landing section.
- Zero instances of "invoice", "InvoiceIQ", "/100" score, MOCI-invoice claims, or government approval claims on the landing page.
- Landing page must be exactly 9 sections: Nav, Hero, Deadline, How It Works (4 steps), Features (5 cards), Who It's For (2 cards), Pricing (2 blocks), Disclaimer strip, Contact + Footer.
- Contact form: Full Name / Firm Name / Email (required, new) / Phone / Number of client files (optional, new) / Message. Routes to support@qaydready.com.
- Do NOT touch authenticated app (dashboards, invoice tables, financial statements module).


