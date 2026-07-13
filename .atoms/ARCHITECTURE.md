---
last_updated: 2026-05-15T13:55:56Z
---

# Architecture Design

## System Overview
QaydReady is a two-tier SaaS for Kuwaiti accounting firms preparing Qayd/XBRL filings. A React + Vite SPA handles the public landing site (QaydReady rebrand) and the authenticated workspace (client-file readiness dashboard, IFRS financial statements module, entity information, XBRL generation). A FastAPI + PostgreSQL backend, deployed on Atoms Cloud, exposes REST endpoints under `/api/v1/` for auth, client files, invoices, financial statements, entity info, firm/super admin, and Mistral-powered extraction. Atoms Cloud provides Auth, database ORM, Object Storage (invoice PDFs, statement uploads), and AI capabilities.

## Tech Stack
- Frontend: React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, lucide-react, sonner, jsPDF, xlsx, papaparse, @dnd-kit, recharts, @lottiefiles/dotlottie-react.
- Backend: FastAPI, SQLAlchemy async, Alembic, PostgreSQL, Pydantic schemas.
- AI / integrations: Mistral API (invoice + statement extraction), Pillow / pillow-heif (image preprocessing), Atoms Cloud AIHub, Stripe (planned for single-filing purchase).
- Infra: Atoms Cloud (Auth, DB, Object Storage), AWS Lambda handler for backend, Atoms preview auto-reload for the SPA.
- i18n: In-house `I18nContext` with EN + AR (RTL) resource bundles; Playfair Display / Inter / Cairo fonts.

## Module Design
| Module | Responsibility | Key Files |
|--------|---------------|-----------|
| Landing / marketing | Public QaydReady site: 9-section landing, demo, login/signup, auth callback | `app/frontend/src/pages/Index.tsx`, `app/frontend/src/pages/Demo.tsx`, `app/frontend/src/pages/AuthCallback.tsx`, `app/frontend/src/components/QaydReadyLogo.tsx` |
| Auth & i18n | Session/JWT handling via Atoms Cloud, EN/AR translations, RTL toggle | `app/frontend/src/contexts/AuthContext.tsx`, `app/frontend/src/contexts/I18nContext.tsx`, `app/frontend/src/components/LanguageToggle.tsx` |
| Dashboard (readiness) | Accountant dashboard: usage card, client-file readiness cards, refresh | `app/frontend/src/pages/Dashboard.tsx`, `app/frontend/src/components/ClientFilesSection.tsx`, `app/frontend/src/components/ClientFileReadinessCard.tsx`, `app/frontend/src/components/UsageCard.tsx`, `app/frontend/src/lib/clientReadiness.ts` |
| Client file detail | Per-client tabs for IFRS statements + Generate XBRL; header actions (Refresh / Upload Trial Balance); invoice UI hidden by rebrand | `app/frontend/src/pages/ClientDetail.tsx`, `app/frontend/src/components/InvoiceTable.tsx`, `app/frontend/src/components/InvoiceUploadOverlay.tsx`, `app/frontend/src/components/MoveToClientDialog.tsx` |
| Financial statements | Income / Balance / Cash Flows / Equity / Notes forms, AI-extract upload, persistence | `app/frontend/src/components/FinancialStatements.tsx`, `app/frontend/src/components/StatementExtractUpload.tsx`, `app/frontend/src/components/EntityInformationForm.tsx`, `app/frontend/src/lib/financialStatementsApi.ts`, `app/frontend/src/lib/xbrlEntityInfoApi.ts` |
| XBRL export | Readiness checklist, IFRS taxonomy mapping, XBRL XML generation and history | `app/frontend/src/lib/xbrlExport.ts`, `app/frontend/src/lib/xbrlValidation.ts`, `app/frontend/src/components/XbrlValidationReport.tsx` |
| Firm / super admin | Firm-wide KPIs, team management, MOCI compliance charts, super-admin billing | `app/frontend/src/pages/FirmAdminDashboard.tsx`, `app/frontend/src/pages/SuperAdminDashboard.tsx`, `app/frontend/src/components/FirmSettings.tsx`, `app/frontend/src/components/FirmOnboardingDialog.tsx` |
| Backend API | REST endpoints for auth, entities, extraction, firm admin | `app/backend/routers/email_auth.py`, `app/backend/routers/client_files.py`, `app/backend/routers/invoices.py`, `app/backend/routers/invoice_extract.py`, `app/backend/routers/financial_statements_extract.py`, `app/backend/routers/firm_admin.py`, `app/backend/routers/super_admin.py` |
| Backend services / data | Business logic, ORM models, Alembic migrations | `app/backend/services/*.py`, `app/backend/models/*.py`, `app/backend/schemas/*.py`, `app/backend/alembic/` |

## Tech Decisions
| Decision | Choice | Rationale |
|----------|--------|-----------|
| Frontend framework | React + Vite + TypeScript + Tailwind + shadcn/ui | Matches Atoms template, gives premium landing + admin UI without heavy component library |
| Backend framework | FastAPI on Atoms Cloud (Lambda) | Async I/O for AI extraction calls; auto-discovered routers under `/api/v1/` |
| Auth | Atoms Cloud built-in user table + local JWT context wrapper | Avoids duplicate admin auth; role separation done via firm/user relations, not new user tables |
| AI extraction | Mistral API via backend services | Best OCR/structure fit for Kuwait invoices/statements; centralized so keys never leak to browser |
| File storage | Atoms Cloud Object Storage buckets (invoices, statements) | Presigned URLs keep binary data off the app DB and out of the frontend bundle |
| i18n | Custom `I18nContext` with EN/AR JSON bundles + RTL toggle | Full control over Arabic typography (Cairo) and bidi wrapping for numeric fields |
| Readiness model (UI) | 18 required fields split into Entity 6 / Income 4 / Balance 4 / Cash 2 / Notes 2 | Landing + dashboard rebrand rule: no "/100" scoring, only field-count readiness |
| Payment (planned) | Stripe via `/api/v1/create_payment_session` + `/verify_payment` | Follows Atoms backend guide; single-filing KWD 199 SKU currently "Coming Soon" |

## File Tree Plan
```
app/
├── backend/
│   ├── main.py                 # [PROTECTED]
│   ├── lambda_handler.py       # [PROTECTED]
│   ├── core/                   # [PROTECTED] config, enums, crypto
│   ├── models/                 # [PROTECTED] auto-generated ORM (client_files, invoices, xbrl_entity_info, financial_statements, firms)
│   ├── routers/                # /api/v1/* endpoints (auto-discovered)
│   ├── services/               # business logic (client_files, email_auth, compliance, image_preprocess, financial_statements)
│   ├── schemas/                # Pydantic request/response models
│   ├── alembic/                # DB migrations
│   └── requirements.txt
└── frontend/
    ├── index.html              # DO NOT modify
    ├── public/assets/          # static images, logos, landing media
    ├── src/
    │   ├── main.tsx / App.tsx  # router entry
    │   ├── contexts/           # AuthContext, I18nContext
    │   ├── pages/              # Index (landing), Demo, Dashboard, ClientDetail, InvoiceDetail, FirmAdminDashboard, SuperAdminDashboard, AuthCallback
    │   ├── components/         # UI components (Header, ClientFilesSection, ClientFileReadinessCard, FinancialStatements, EntityInformationForm, InvoiceTable, QaydReadyLogo, LanguageToggle, UsageCard, ...)
    │   ├── components/ui/      # shadcn/ui primitives
    │   ├── lib/                # api client, clientFilesApi, financialStatementsApi, xbrlEntityInfoApi, xbrlExport, xbrlValidation, invoiceExport, invoiceUpload, clientReadiness
    │   ├── i18n/               # EN/AR translation bundles
    │   ├── index.css           # Tailwind + design tokens
    │   ├── tailwind.config.ts
    │   └── vite.config.ts
    └── package.json
```

## Implementation Guide
1. Preview auto-reloads on file changes; never restart the dev server or edit `.mgx/config.yaml`.
2. Landing changes stay confined to `pages/Index.tsx`, marketing subcomponents, and `contexts/I18nContext.tsx` — never touch authenticated dashboards, `InvoiceTable`, or the Financial Statements module from a landing task.
3. When adding UI copy, add both EN and AR keys to `I18nContext` and verify RTL layout via `LanguageToggle`.
4. Readiness math lives in `src/lib/clientReadiness.ts`; keep the 18-field breakdown (Entity 6 / Income 4 / Balance 4 / Cash 2 / Notes 2) as the single source of truth for both dashboard cards and any future report.
5. Data access uses `client.entities.*` and `client.storage.*` from `@/lib/api` (Atoms web-sdk); do not enforce RLS on the frontend.
6. Backend edits are limited to `routers/`, `services/`, `schemas/`, `alembic/`. Never modify `core/`, `models/`, `main.py`, or `lambda_handler.py`. All routes must live under the `/api/v1/` prefix.
7. New tables must be provisioned via `BackendManager.create_tables` with a full JSON schema; never write raw SQL DDL, and never create a users table (Atoms Cloud owns user identity).
8. Object storage: invoices go through the existing `invoices` bucket via presigned upload URLs; statement uploads follow the same pattern. Store only object keys in the DB.
9. Payment work must implement `/api/v1/create_payment_session` and `/api/v1/verify_payment` in a new `routers/payments.py`, then call `SecretManager.builtin_intg_authz("stripe")` before wiring the checkout button.
10. Before ending any task: `pnpm run lint` and `pnpm run build` inside `app/frontend`, plus `python -m py_compile` on any changed backend Python files.

