# ReconFlow

**Every material movement accounted for.**

ReconFlow is a job-work and material reconciliation application for textile and garment manufacturers. It connects vendor and material master data, job work orders, posted challans and receipts, quality classification, material loss calculations, vendor billing exceptions, and operational reports.

## Start locally

Prerequisites: Node.js 24 (or a compatible Next.js-supported Node version) and npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then select **Open demo workspace**. The local development environment provides a clearly labeled fictional Punjab Knitwear Industries organization when Supabase is unavailable. Its PostgreSQL-compatible PGlite database persists under `.reconflow/`. Create a separate organization from the demo banner for a clean workflow.

For an authenticated Supabase deployment, copy `.env.example` to `.env.local`, enter your project's public URL and anon/publishable key, set `RECONFLOW_DEMO_MODE=false`, and apply the SQL migrations in order. See [deployment](docs/deployment.md).

## Try the reconciliation workflow

1. Create an organization, vendor, and material with a base unit of kg and value ₹350/kg.
2. Create a 1,000 kg job order at ₹45/kg, accepted-quantity billing, and 5% loss tolerance.
3. Approve the order. Post a 1,000 kg issue.
4. Receive 600 kg and classify it as accepted. The pending balance is 400 kg.
5. Receive 320 kg and classify it as accepted. Confirm physical completion.
6. Review 80 kg actual loss, 50 kg allowed loss, 30 kg excess loss, and ₹10,500 potential exposure.
7. Record an invoice for 1,000 kg at ₹45/kg. Expected pre-tax charges are ₹41,400 and potential overbilling is ₹3,600.
8. Review the discrepancy, add notes, and export the reconciliation report.

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

See the [implementation roadmap](docs/development-plan.md), [progress](docs/progress.md), [architecture](docs/architecture.md), [database](docs/database.md), [permissions](docs/permissions.md), [business rules](docs/business-rules.md), and [testing](docs/testing.md).

This repository is an incremental implementation. The progress document tracks remaining production features and verification.
