# ReconFlow Supabase

Use the official Supabase CLI v3 to manage this application's migrations. The `config.jsonc` file defines local development and branch settings. The private `reconflow-documents` bucket and its policies are created by migration, and the fictional PGlite demo seed is excluded from hosted deployments.

The repository is connected to Supabase using GitHub integration. Set the working directory to `.` and enable deployment to the `main` production branch for automatic migration deployment. Review deployment results before applying migrations manually; use migration history to determine whether any are pending.

See [deployment instructions](../docs/deployment.md) for account login, remote configuration, authentication and application environment variables.
