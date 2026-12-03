# Plateforme Motakharijin (المتخرجين)

Digital graduation dossier management, auditing, and official report (*procès-verbal*) platform for the **Université de la Formation Continue (UFC) — SDED**.

Motakharijin digitizes and centralizes the verification of **Licence (L3)** and **Master (M2)** graduation dossiers across **54 regional centers**. Regional center operators upload required supporting documents, central SDED auditors review and validate or reject dossiers, and official *procès-verbaux* (PV) are generated—with bilingual **French / Arabic** support and full audit traceability.

---

## Architecture & Tech Stack

This repository is organized as a monorepo with two applications and documentation:

- **`api/`** — Backend REST API
  - **NestJS 12** (`@nestjs/common`, `@nestjs/jwt`, `@nestjs/passport`, `@nestjs/throttler`, `@nestjs/swagger`)
  - **Prisma 6** ORM with **PostgreSQL**
  - **Argon2** password hashing, **BullMQ** + **ioredis**
  - **pdf-lib** & **xlsx** (`file:vendor/xlsx-0.20.3.tgz`) for PV generation and national Excel imports
  - **Vitest** + **Supertest** for unit, security, and E2E tests
- **`web/`** — Frontend Web Application
  - **Next.js 16.4** (App Router) + **React 19** + **TypeScript 5**
  - **Tailwind CSS v4** + **Radix UI** + **Lucide React**
  - Bilingual **FR / AR** UI, light/dark theme (light by default), keyboard-driven focus mode
- **`docs/`** — Platform guides, deployment notes, and security audit reports

---

## Core Workflow

1. **National Excel Import** — Central administration / central auditors import the annual national list of graduates; students are automatically assigned to their regional centers. Supplementary imports support adding missed students with duplicate detection.
2. **Document Digitization** — Center operators (L3 / M2) upload supporting documents as images (**JPG, JPEG, PNG, WEBP**, max 15 MB, automatically compressed client-side and validated by magic bytes server-side).
3. **Completeness Check** — When all mandatory documents for the student's cycle/specialty (and foreign-student status, if applicable) are uploaded, the dossier automatically transitions to **Pending Audit**.
4. **Audit & Decision** — Central auditors or scoped sub-auditors review all documents in split-screen or keyboard-driven Focus mode and **Validate** or **Reject** (with structured rejection reasons).
5. **Correction Cycle** — Rejected dossiers appear in the center's correction queue; operators replace the flagged documents and resubmit for audit.
6. **PV & Archiving** — Official *procès-verbaux* can be printed for validated, rejected, pending, or non-ready dossiers. At year-end, the academic campaign is archived and sealed in read-only mode.

---

## Roles & Permissions

| Role | Scope | Main Responsibilities |
|---|---|---|
| **Central Admin** (`CENTRAL_ADMIN`) | National | Full platform configuration: users & roles, centers, specialties, document rules & exceptions, rejection reasons, academic years/archives, Excel column mapping, foreign students, audit & PV access |
| **Central Auditor** (`CENTRAL_AUDITOR`) | National | Audit dossiers, national & supplementary Excel imports, generate PVs, manage sub-auditors & their scopes, track sub-auditor activity, manage foreign students & transfers, view personal & team statistics |
| **Sub-Auditor** (`SUB_AUDITOR`) | Assigned centers & cycles | Audit dossiers, generate PVs, manage foreign students & transfers within assigned scope; cannot override a central auditor's decision; personal statistics only |
| **Center Director** (`SUPER_OPERATOR`) | Own center | Manage center L3/M2 operators, track operator activity/productivity, view center dossiers (read-only), generate center PVs, view analytics & manage transfers |
| **L3 / M2 Operator** (`CENTER_LICENCE` / `CENTER_MASTER`) | Own center & cycle | Upload/replace dossier images, fix rejected dossiers, add personal notes, initiate student transfers; locked out from modifying already-validated dossiers |

---

## Key Security & Integrity Controls

- **Validated Dossier Lock**: Once a dossier is `VALIDATED`, center roles cannot upload or replace its documents (enforced at controller and database transaction row-lock levels).
- **Strict Image Upload Validation**: Server-side magic-byte verification for JPG/JPEG/PNG/WEBP, MIME/extension consistency checks, and filename sanitization.
- **Center & Scope Isolation**: Strict guards ensure center users only access their own center/cycle and sub-auditors only access their assigned centers/cycles.
- **Decision Hierarchy**: Sub-auditors cannot modify decisions made by central auditors.
- **HTTP Hardening & CSRF Protection**: Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`), origin checks for state-changing requests, proxy-aware rate limiting (`TRUST_PROXY`), and Argon2 password hashing.
- **Full Audit Log**: Uploads, validations, rejections, transfers, foreign-student status changes, and logins/logouts are recorded with actor and timestamp.

---

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended)
- **PostgreSQL**
- **Redis** (for BullMQ / ioredis)

### 1. Backend (`api/`)

```bash
cd api
npm ci
```

Configure `api/.env` with your database, Redis, JWT, and proxy settings, then initialize Prisma and start the API:

```bash
npx prisma generate
npx prisma db push
npm run seed          # optional: seed initial data
npm run start:dev     # development (watch mode)
# or for production:
npm run build
npm run start:prod
```

Useful API scripts:
- `npm test` — Run Vitest suite
- `npm run test:e2e` — Run E2E tests
- `npm run lint` — Run `oxlint`
- `npm run seed:supervisors` — Seed supervisor accounts
- `npm run year:set` — Academic year CLI
- `npm run it:credentials` — IT credentials CLI
- `npm run reset:national` — National reset CLI

### 2. Frontend (`web/`)

```bash
cd web
npm ci
npm run dev           # development server (binds 0.0.0.0)
# or for production:
npm run build
npm run start
```

---

## Documentation (`docs/`)

- **Platform Presentation Guides**
  - French: [docs/presentation/guide_plateforme_fr.html](docs/presentation/guide_plateforme_fr.html) · [PDF](docs/presentation/Motakharijin_Guide_Plateforme_FR.pdf)
  - Arabic: [docs/presentation/guide_plateforme_ar.html](docs/presentation/guide_plateforme_ar.html) · [PDF](docs/presentation/Motakharijin_Guide_Plateforme_AR.pdf)
  - Performance Report (FR): [docs/presentation/performance_fr.html](docs/presentation/performance_fr.html) · [PDF](docs/presentation/Motakharijin_Performances_FR.pdf)
- **Deployment & Feature Notes**
  - [docs/AJOUT_COMPLEMENTAIRE_DETECTION_DOUBLONS.md](docs/AJOUT_COMPLEMENTAIRE_DETECTION_DOUBLONS.md)
