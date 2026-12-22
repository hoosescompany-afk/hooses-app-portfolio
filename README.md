# Hooses — room-rental management app

Hooses is a SaaS for managing houses rented **room by room** (and whole houses), built for a property-management
business in Portugal and running in production at [app.hooses.com](https://app.hooses.com) (sign-in required).
The company website is [www.hooses.com](https://www.hooses.com).

This repository is a **portfolio copy**: the full application code, without the commit history, internal planning
documents, the marketing site or any real customer data. Everything you see in the demo data is invented.

## What it does

The same product has two sides.

**Management** (owner or property manager)
- Houses, rooms and their attributes, owners, bank account and legal data, common areas and house rules.
- Tenants, contracts and the full contract lifecycle: drafting, an online form each future tenant fills in,
  the contract generated as a PDF from the organisation's own templates (Word or Markdown, validated on upload),
  signing outside the app, importing contracts signed elsewhere (the PDF is read in the browser to pre-fill the form),
  renewal, termination, move-out inspection and settlement of the deposit.
- Rent, income and expenses, with recurring expenses, loans split into interest and principal, and utility bills
  read by AI from the invoice file.
- Utility allowances: the database closes each calendar month on its own, splits any excess between tenants by the
  days each one lived there, and posts it to the right rent, deposit or debt.
- Owner reports by month, quarter, semester or year, with comparisons, management fee, taxes, cash flow and return
  on investment (with the property value estimated from national statistics), exported to PDF.
- An inbox for tenant messages, maintenance tickets, legal alerts (renewals and tax-authority deadlines, also sent by
  a daily email) and a pipeline of prospective tenants with a public enquiry form.

**Resident** (tenant)
- Book shared spaces (kitchen, laundry…) under each house's rules, see and pay rent, read documents and the house
  rules, report problems (optionally anonymously), house notices, access codes and how-to videos, and a group chat.

## Technical overview

| | |
|---|---|
| Front end | React 19, TypeScript, React Router, Vite |
| Back end | Supabase: Postgres with row-level security, Auth, Storage, Realtime, Edge Functions (Deno) |
| Documents | `@react-pdf/renderer` (contracts, house rules and reports as real-text A4 PDFs, generated in the browser), `pdf.js`, `mammoth` |
| Email | Resend, through a Supabase Auth email hook and scheduled functions (`pg_cron` + `pg_net`) |
| AI | Claude API, in an Edge Function that reads utility invoices (the key lives only in the function's secrets) |
| Hosting | Vercel |

Size: about 115 000 lines of TypeScript, 12 500 lines of CSS and 123 SQL migrations (20 000 lines).

Some design decisions worth reading in the code:

- **Multi-tenant security in the database.** Every table carries the organisation in its foreign keys, and access is
  enforced by row-level security policies over helper functions in a private schema (`supabase/migrations`). Writes that
  need business rules go through `security definer` functions that re-check the same rules as the app, with the same
  user-facing messages, so a second device or a crafted request cannot bypass them.
- **Facts are stored, states are derived.** Payment status, contract status, deposit status and alerts are computed
  from dates and records (for example `src/pagamentos/regra.ts`, `src/gestao/alertasLegais.ts`), and the same rule is
  mirrored in SQL where the database has to act on it.
- **Money in integer cents** throughout, with largest-remainder rounding when amounts are split
  (`src/dados/contaDoMes.ts`).
- **Idempotent writes.** Forms fix their record id when they open, so a retry after a lost response never creates a
  duplicate; concurrent edits are detected by version and refused with a clear message.
- **A design system as the single visual source** (`src/styles/`), with tokens only, a fixed text scale
  (`ESCALA-DE-TEXTO.md`) and motion rules that respect `prefers-reduced-motion`.

## Language

The product is built for Portuguese customers, so the interface, the identifiers and the comments are written in
European Portuguese on purpose: the domain (Portuguese rental law, tax rules, contract clauses) reads more precisely in
its own language.

## Folders

```
src/
  paginas/         pages (management and residente/ for the tenant side)
  componentes/     shared components, forms and sheets
  gestao/          derived views and rules for the management side
  contratacao/     contract drafting, the PDF engine and contract import
  contratos/       termination, move-out and deposit settlement
  dados/           domain types and demo data
  lib/             Supabase client, stores with Realtime, storage helpers
  styles/          the design system
supabase/
  migrations/      schema, policies and database functions
  functions/       Edge Functions (account emails, legal alerts, invoice reading, enquiry emails)
templates_agreements/, template_regulation/   contract and house-rules templates read by the PDF engine
```

## Running it

```
npm install
cp .env.example .env.local   # add your Supabase project URL and publishable key
npm run dev
```

The app needs a Supabase project with the migrations in `supabase/migrations` applied.

## Author

Bruno Fonseca — product, design and development.
