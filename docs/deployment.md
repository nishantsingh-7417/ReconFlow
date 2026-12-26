# Deployment

## Local development

Install dependencies with `npm ci` and run `npm run dev`. Open http://localhost:3000. With no Supabase credentials, the development-only demo entry point seeds a fictional company into a local PGlite database. Seed data, documents and any workspaces created in demo mode persist in `.reconflow/`. Use `RECONFLOW_DEMO_DIR` to choose a different local directory. Keep that directory backed up if the demo data matters.

## Hosted Supabase setup

1. Create a Supabase project under your organization.
2. Apply the files in `supabase/migrations` in ascending order using the Supabase CLI migration workflow, or review and apply each migration with the SQL editor on a fresh project.
3. In Auth settings, configure the production Site URL and allowed redirect URLs for `/auth/callback` and password recovery. Enable email verification and configure the email delivery provider before real onboarding.
4. Copy `.env.example` to `.env.local` for local authenticated development. Configure the deployment environment separately:
   - `NEXT_PUBLIC_SUPABASE_URL`: project URL.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: public anon or publishable API key.
   - `RECONFLOW_DEMO_MODE=false`.
5. Run lint, typecheck, Vitest, Playwright and `npm run build`.
6. Deploy the Next.js app to a Node.js-compatible host. Use `npm start` for a standalone Node deployment. HTTPS is required for the secure production session cookie.
7. Verify signup, confirmation email, login, password recovery, invitation acceptance, role changes, organization switching, tenant isolation and private document access with multiple real test accounts before onboarding production users.

The build script uses Webpack because the development environment's Turbopack production CSS worker could not bind to a local port. The locally verified database uses the same operational SQL as hosted Supabase. Supabase Auth, hosted Storage, storage-specific policies, email delivery and deployment have not been exercised because no project credentials were supplied.

## Production operations

Configure Supabase backups, email rate limits, logging and monitoring, and test restore procedures. Size the database for expected transaction history. Add paginated query RPCs and reporting performance tests before high-volume use. Review the current outstanding scope in the progress document.
