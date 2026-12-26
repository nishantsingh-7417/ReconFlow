"use server";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  cookieOptions,
  demoCookie,
  orgCookie,
  requireSession,
  rpc,
} from "@/lib/db/session";
import { demoEnabled } from "@/lib/db/demo";
import { supabase } from "@/lib/supabase/server";
import { validateCommand } from "@/lib/validation/commands";

export interface ActionState {
  error?: string;
  success?: string;
  id?: string;
}
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Unable to complete the operation";
const safeError = (error: unknown) => {
  const value = message(error);
  if (/duplicate key|unique constraint/i.test(value))
    return "A record with this code or reference already exists.";
  if (
    /foreign key|check constraint|not-null constraint|invalid input syntax/i.test(
      value,
    )
  )
    return "The record contains an invalid value or relationship.";
  return value.length < 350
    ? value
    : "Unable to complete the operation. Check the supplied values.";
};
export async function runCommand(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  if (!session.organization) return { error: "Select an organization" };
  try {
    const action = String(form.get("action"));
    const requestId = z.uuid().parse(form.get("request_id"));
    const submittedOrg = z.uuid().parse(form.get("organization_id"));
    if (submittedOrg !== session.organization.id)
      throw new Error("Organization changed. Refresh and try again.");
    const payload = Object.fromEntries(
      Array.from(form.entries()).filter(
        ([k, v]) =>
          ![
            "action",
            "request_id",
            "organization_id",
            "$ACTION_REF_1",
          ].includes(k) &&
          !k.startsWith("$ACTION_") &&
          typeof v === "string" &&
          v !== "",
      ),
    ) as Record<string, string>;
    const validated = validateCommand(action, payload);
    const result =
      action === "reversal"
        ? await rpc<{ id: string; warning?: string }>(
            session.demo,
            "rf_reverse_material",
            [
              submittedOrg,
              requestId,
              payload.kind,
              payload.source_line,
              payload.reason,
            ],
          )
        : await rpc<{ id: string; warning?: string }>(
            session.demo,
            "rf_command",
            [submittedOrg, requestId, action, validated],
          );
    revalidatePath("/app", "layout");
    return { success: result.warning ?? "Changes saved.", id: result.id };
  } catch (error) {
    return { error: safeError(error) };
  }
}
export async function enterDemo() {
  if (!demoEnabled()) redirect("/login");
  const jar = await cookies();
  jar.set(demoCookie, "1", cookieOptions);
  const memberships = await rpc<{ id: string; name: string }[]>(
    true,
    "rf_memberships",
  );
  const seeded = memberships.find(
    (x) => x.name === "Punjab Knitwear Industries",
  );
  if (seeded) jar.set(orgCookie, seeded.id, cookieOptions);
  else jar.delete(orgCookie);
  redirect("/app/dashboard");
}
export async function logout() {
  const jar = await cookies();
  if (jar.get(demoCookie)?.value !== "1") {
    try {
      const client = await supabase();
      await client.auth.signOut();
    } catch {}
  }
  jar.delete(demoCookie);
  jar.delete(orgCookie);
  redirect("/login");
}
export async function switchOrganization(form: FormData) {
  const session = await requireSession();
  const id = String(form.get("organization_id"));
  if (session.memberships.some((x) => x.id === id)) {
    (await cookies()).set(orgCookie, id, cookieOptions);
  }
  redirect("/app/dashboard");
}
export async function createOrganization(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const name = z.string().trim().min(2).max(120).parse(form.get("name"));
    const id = await rpc<string>(session.demo, "rf_create_org", [name]);
    (await cookies()).set(orgCookie, id, cookieOptions);
  } catch (error) {
    return { error: safeError(error) };
  }
  redirect("/app/dashboard");
}
export async function acceptInvite(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const id = await rpc<string>(session.demo, "rf_accept_invite", [
      z.uuid().parse(form.get("token")),
    ]);
    (await cookies()).set(orgCookie, id, cookieOptions);
  } catch (error) {
    return { error: safeError(error) };
  }
  redirect("/app/dashboard");
}
export async function updateProfile(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    await rpc(session.demo, "rf_profile", [
      z.string().max(120).parse(form.get("display_name")),
    ]);
    return { success: "Profile saved." };
  } catch (error) {
    return { error: safeError(error) };
  }
}
export async function authAction(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const kind = String(form.get("kind"));
  let destination = "";
  try {
    const client = await supabase();
    const jar = await cookies();
    const host = (await headers()).get("origin") ?? "http://localhost:3000";
    if (kind === "reset") {
      const password = z.string().min(8).parse(form.get("password"));
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      destination = "/app/dashboard";
    } else {
      const email = z.email().parse(form.get("email"));
      if (kind === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: host + "/auth/callback?next=/reset-password",
        });
        if (error) throw error;
        return {
          success:
            "If this address is registered, check your email for a reset link.",
        };
      }
      const password = z.string().min(8).parse(form.get("password"));
      if (kind === "signup") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: host + "/auth/callback" },
        });
        if (error) throw error;
        if (!data.session)
          return { success: "Check your email to verify your account." };
        destination = "/onboarding";
      } else {
        const { error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        destination = "/app/dashboard";
      }
    }
    jar.delete(demoCookie);
    jar.delete(orgCookie);
  } catch (error) {
    return { error: safeError(error) };
  }
  redirect(destination);
}
