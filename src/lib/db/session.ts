import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDemoDb, demoEnabled } from "./demo";
import { localRpc } from "./local-bootstrap";
import { supabase, supabaseConfigured } from "../supabase/server";
import type { Membership, Snapshot } from "./types";

export interface Session {
  demo: boolean;
  email: string;
  memberships: Membership[];
  organization: Membership | null;
}
export const demoCookie = "rf-demo",
  orgCookie = "rf-org";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production" && !demoEnabled(),
  maxAge: 60 * 60 * 24 * 30,
};
const names: Record<string, string[]> = {
  rf_create_org: ["org_name"],
  rf_memberships: [],
  rf_profile: ["display"],
  rf_accept_invite: ["invite_token"],
  rf_snapshot: ["org"],
  rf_command: ["org", "request_id", "action_name", "payload"],
  rf_import_batch: ["org", "kind", "file_name", "digest", "rows"],
  rf_reverse_material: ["org", "request_id", "kind", "source_line", "reason"],
};

export async function rpc<T>(
  demo: boolean,
  name: string,
  args: unknown[] = [],
): Promise<T> {
  if (demo)
    return localRpc<T>(
      await getDemoDb(),
      name,
      args.map((v, i) =>
        (name === "rf_command" && i === 3) ||
        (name === "rf_import_batch" && i === 4)
          ? JSON.stringify(v)
          : v,
      ),
    );
  const client = await supabase();
  const params = Object.fromEntries(
    names[name].map((key, i) => [key, args[i]]),
  );
  const { data, error } = await client.rpc(name, params);
  if (error) throw new Error(error.message);
  return data as T;
}
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const demo = demoEnabled() && jar.get(demoCookie)?.value === "1";
  let email = "demo@reconflow.local";
  if (!demo) {
    if (!supabaseConfigured()) return null;
    const client = await supabase();
    const { data } = await client.auth.getUser();
    if (!data.user) return null;
    email = data.user.email ?? "";
  }
  const memberships = await rpc<Membership[]>(demo, "rf_memberships");
  const organization =
    memberships.find((item) => item.id === jar.get(orgCookie)?.value) ??
    memberships[0] ??
    null;
  return { demo, email, memberships, organization };
}
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
export async function requireWorkspace() {
  const session = await requireSession();
  if (!session.organization) redirect("/onboarding");
  const snapshot = await rpc<Snapshot>(session.demo, "rf_snapshot", [
    session.organization.id,
  ]);
  return { session, snapshot };
}
