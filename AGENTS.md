# ReconFlow development conventions

- Use npm, strict TypeScript, Next.js App Router and PostgreSQL migrations.
- Keep business rules independent of React and use decimal arithmetic for money and quantities.
- Scope every company-owned record and query by organization. Check roles in database operations.
- Material postings are append-only. Corrections require an auditable compensating movement.
- Keep demo data fictional and explicitly enabled. Never commit credentials or local databases.
- Use compact, accessible interfaces that expose only functioning modules.
- Run npm run lint, npm run typecheck, npm test and npm run build before reporting completion.
- Maintain docs/progress.md and migration/permission documentation across phases.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
