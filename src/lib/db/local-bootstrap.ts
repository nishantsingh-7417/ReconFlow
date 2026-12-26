import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const demoUser = "a0000000-0000-4000-8000-000000000001";

export async function migrateLocal(db: PGlite) {
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users(id uuid primary key, email text);
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('email',(select email from auth.users where id=auth.uid()))
    $$;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
    end $$;
    create table if not exists public.local_migrations(name text primary key);
    grant usage on schema auth,public to authenticated,anon;
  `);
  for (const name of [
    "202612260001_foundation.sql",
    "202612260002_security.sql",
    "202612260003_operations.sql",
    "202612260005_hardening.sql",
    "202612260006_workflow_extensions.sql",
    "202612260007_import_registers.sql",
    "202612260009_material_reversals.sql",
  ]) {
    const found = await db.query(
      "select name from local_migrations where name=$1",
      [name],
    );
    if (!found.rows.length) {
      const sql = await readFile(
        path.join(process.cwd(), "supabase/migrations", name),
        "utf8",
      );
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.query("insert into local_migrations values($1)", [name]);
      });
    }
  }
  await db.query(
    "insert into auth.users values ($1,$2) on conflict do nothing",
    [demoUser, "demo@reconflow.local"],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    demoUser,
  ]);
}

export async function localRpc<T>(
  db: PGlite,
  name: string,
  args: unknown[] = [],
): Promise<T> {
  const allowed = [
    "rf_create_org",
    "rf_memberships",
    "rf_profile",
    "rf_accept_invite",
    "rf_snapshot",
    "rf_command",
    "rf_import_batch",
    "rf_reverse_material",
  ];
  if (!allowed.includes(name))
    throw new Error("Unsupported database operation");
  const parameters = args.map((_, i) => "$" + (i + 1)).join(", ");
  const { rows } = await db.query<{ value: T }>(
    `select public.${name}(${parameters}) as value`,
    args,
  );
  return rows[0].value;
}
