# ReconFlow implementation roadmap

1. Foundation: Next.js, strict TS, design system, schema, Supabase SSR, organization onboarding, demo database, responsive shell.
2. Master data: vendors, materials, units, processes, agreements and search.
3. Operations: job orders, approval, issues, receipts, allocation, ledger and print documents.
4. Reconciliation: completion, pending material, loss and gain, exceptions and discrepancy review.
5. Billing: invoice eligibility, cumulative allocations, match rates and amounts, approval.
6. Data: validated imports with preview and idempotency, operational reports, downloads, dashboard analytics.
7. Readiness: integration and end-to-end tests, security, accessibility, responsive review, deployment documentation.

Each phase is built around the same organization-scoped data model. Initial releases prioritize same-unit textile flows. Incompatible units or transformations require an explicit validated conversion before posting.
