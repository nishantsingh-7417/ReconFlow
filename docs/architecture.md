# Architecture

ReconFlow uses Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn-compatible UI components, Supabase SSR/Auth/PostgreSQL/Storage, Decimal.js, Recharts, ExcelJS, PDF-lib, Vitest and Playwright.

## Runtime

- Server components load the signed-in user's organization membership and permission-scoped snapshot. Client components handle form interaction, charts and navigation.
- Mutations use Next.js server actions with Zod validation. PostgreSQL security-definer RPCs independently check authenticated membership and roles.
- PostgreSQL numeric columns and SQL calculations are authoritative for posting and financial matching. The independent Decimal.js engine renders and tests equivalent physical reconciliation.
- Tenant-aware foreign keys prevent cross-company relationships, and RLS constrains direct authenticated reads. Client roles have no direct write privileges for business tables.
- Document sequences and request IDs are generated and checked within a database transaction. A company-level row lock serializes mutations to protect quantities and posting retries. Posted records have immutable triggers.
- Local demo uses the same migration and RPC code in PGlite, a local PostgreSQL-compatible runtime. A demo cookie selects the explicit local session. It has its own fictional identity and filesystem storage.
- Hosted mode uses Supabase Auth, verified server-side user identity, secure SSR cookies, and a private organization-prefixed document bucket.

## Modules

`src/app` contains routes, server actions and route handlers. `src/features` groups dashboard, masters, operational pages, imports, reports and documents. `src/domain` contains independent reconciliation, billing, unit conversion and role logic. `src/lib/db` is the typed database/session boundary. `supabase/migrations` contains schema and business transactions. `supabase/seed/demo.ts` builds consistent fictional records through the same posting RPCs.

The current snapshot approach minimizes implementation complexity for the initial vertical slice. Before onboarding companies with large transaction histories, introduce paginated read RPCs, indexed filtered aggregation, and streaming report exports. Multiple jobs are supported, with separate base-unit lines, and documents can be attached to a job.
