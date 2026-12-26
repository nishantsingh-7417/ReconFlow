import { requireSession } from "@/lib/db/session";
import { createOrganization, acceptInvite, logout } from "@/app/actions";
import { BasicForm, Field } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import Link from "next/link";
export default async function Onboarding() {
  const session = await requireSession();
  return (
    <>
      <h1>Create an organization</h1>
      <p className="text-slate-500 mb-6">
        Set up a workspace for your company.{" "}
        {session.demo ? "This is an isolated local demo organization." : ""}
      </p>
      <BasicForm action={createOrganization} submit="Create organization">
        <Field
          name="name"
          label="Company name"
          placeholder="e.g. Punjab Knitwear Industries"
          required
        />
      </BasicForm>
      <div className="mt-6 border-t border-slate-200 pt-5">
        <h2 className="font-semibold mb-3">Join an existing organization</h2>
        <BasicForm action={acceptInvite} submit="Accept invitation">
          <Field name="token" label="Invitation token" required />
        </BasicForm>
      </div>
      {session.organization && (
        <Link className="text-link mt-4" href="/app/dashboard">
          Back to workspace
        </Link>
      )}
      <form action={logout} className="mt-3">
        <Button variant="ghost" type="submit">
          Sign out
        </Button>
      </form>
    </>
  );
}
