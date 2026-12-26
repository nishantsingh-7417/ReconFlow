# Deployment

## Local development

Install dependencies with `npm ci` and run `npm run dev`. Open http://localhost:3000. With no Supabase credentials, the development-only demo entry point seeds a fictional company into a local PGlite database. Seed data, documents and any workspaces created in demo mode persist in `.reconflow/`. Use `RECONFLOW_DEMO_DIR` to choose a different local directory. Keep that directory backed up if the demo data matters.

## Current hosted project

The existing ReconFlow Supabase project (`ybebxsfhfuyntqlngrgd`, region `eu-west-1`) was linked and configured on 26 Dec 2026. All nine migrations were applied using the official CLI after confirming the public schema was empty. The database has 34 public tables protected by row-level security, 17 operational RPC/helper functions, and the private `reconflow-documents` bucket with three storage policies.

The local app uses a public publishable API key in the ignored `.env.local` file. Demo mode is disabled for the connected app. Password-based sign-in, browser session persistence, onboarding access, logout, tenant isolation, and transactional loss/invoice calculations were verified on the hosted project with temporary or rolled-back test records.

**Application URL:** http://127.0.0.1:3000. Create your first real authenticated user and organization through the application's signup and onboarding screens. Hosted email confirmation delivery, private file upload/download and production application hosting remain to be exercised with real accounts and deployment settings.

## Hosted Supabase setup

1. Create a Supabase project under your organization. The ReconFlow GitHub repository is `nishantsingh-7417/ReconFlow`.
2. In the Supabase project GitHub integration, select that repository, set the working directory to `.`, select the `main` production branch and enable deployment to production. The nine versioned migrations live in `supabase/migrations`. Review deployment history and apply only pending migrations. Local demo seed data is disabled in Supabase configuration.
3. In Auth settings, enable email signup and confirmation, set a minimum password length of eight, disable anonymous signup, and set the Site URL and redirect allowlist. For local development use `http://localhost:3000`, and allow `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/callback?next=/reset-password` and the corresponding `127.0.0.1` URLs. Set the real hosting URL when deploying publicly. Configure the email delivery provider before real onboarding.
4. Copy `.env.example` to `.env.local` for local authenticated development. Configure the deployment environment separately:
   - `NEXT_PUBLIC_SUPABASE_URL`: project URL.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: public anon or publishable API key.
   - `RECONFLOW_DEMO_MODE=false`.
5. Run lint, typecheck, Vitest, Playwright and `npm run build`.
6. Deploy the Next.js app to a Node.js-compatible host. Use `npm start` for a standalone Node deployment. HTTPS is required for the secure production session cookie.
7. Verify signup, confirmation email, login, password recovery, invitation acceptance, role changes, organization switching, tenant isolation and private document access with multiple real test accounts before onboarding production users.

The build script uses Webpack because the development environment's Turbopack production CSS worker could not bind to a local port. The local and hosted databases use the same operational SQL. Hosted Auth login and the schema, RLS and storage policy installation were verified. Real email delivery, hosted Storage operation tests and a public application deployment are pending.

## Supabase CLI access and migration deployment

Use the official CLI v3 to inspect the project and existing migration history before deploying new changes:

```bash
npm exec --yes --package supabase -- supabase login
npm exec --yes --package supabase -- supabase projects list
npm exec --yes --package supabase -- supabase link --project-ref YOUR_PROJECT_REF
npm exec --yes --package supabase -- supabase migration list --remote
npm exec --yes --package supabase -- supabase db push --remote --dry-run
```

The login is performed by the account owner; the CLI stores the credential using native credential storage when available. Only if migration history reports pending migrations and the target is confirmed, apply them with `supabase db push --remote`. When the GitHub deployment has applied all nine, there is no need to run the same migrations again. Check hosted configuration with `supabase config diff --remote=YOUR_PROJECT_REF` before pushing approved Auth settings. The GitHub integration deploys migrations by default; production Auth settings must be configured separately or managed with an explicit remote configuration.

Never store the database password, Supabase access token or service role key in Git. Only the project API URL and publishable key are needed by the application.

References: [GitHub integration](https://supabase.com/docs/guides/deployment/branching/github-integration) and [remote config as code](https://supabase.com/docs/guides/local-development/config-as-code).

## Production operations

Configure Supabase backups, email rate limits, logging and monitoring, and test restore procedures. Size the database for expected transaction history. Add paginated query RPCs and reporting performance tests before high-volume use. Review the current outstanding scope in the progress document.
