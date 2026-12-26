# Testing

`npm test` runs Vitest against independent Decimal.js engines and a real PGlite database created in memory. Tests apply the common SQL migrations, exercise demo seed consistency, approval, exact physical and billing calculations, role and tenant restrictions, immutable records, retry idempotency, cumulative receipt allocation, duplicates, atomic import rollback, multi-line job orders and reversal-aware receipt allocation.

`npm run test:e2e` runs Playwright in a dedicated temporary demo database with a development server on port 3100. It uses installed Chrome when available on macOS, or the Playwright Chromium browser elsewhere (`npx playwright install chromium`). The browser scenario covers organization onboarding, vendor and material creation, creating/approving an order, partial receipts, final loss exposure, invoice discrepancy detection/review, report downloads, master spreadsheet import, document upload/download and responsive navigation.

Run the complete suite with:

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

Hosted Supabase verification was performed on 26 Dec 2026: all nine migrations, 34 RLS-enabled application tables, private document bucket and policies, confirmed-user password authentication, browser session persistence, authenticated onboarding, logout and tenant access denial. Hosted PostgreSQL also verified both partial receipt allocations and the requested loss and invoice exposure values in an intentionally rolled-back transaction. The synthetic Auth account was removed. The existing PGlite suite covers the shared migrations and business logic. Actual hosted email delivery and private document upload/download remain pending.
