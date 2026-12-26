import Link from "next/link";
import { authAction } from "@/app/actions";
import { BasicForm, Field, Hidden } from "@/components/ui/form";
import { supabaseConfigured } from "@/lib/supabase/server";
export default function Signup() {
  return (
    <>
      <h1>Create your account</h1>
      <p className="text-slate-500 mb-6">
        Start your organization&apos;s ReconFlow workspace.
      </p>
      {supabaseConfigured() ? (
        <BasicForm action={authAction} submit="Create account">
          <Hidden name="kind" value="signup" />
          <Field name="email" label="Work email" type="email" required />
          <Field
            name="password"
            label="Password"
            type="password"
            required
            help="At least 8 characters."
          />
        </BasicForm>
      ) : (
        <div className="feedback error">
          Account registration requires a configured Supabase project.
        </div>
      )}
      <p className="mt-5 text-sm">
        <Link className="text-link" href="/login">
          Return to sign in
        </Link>
      </p>
    </>
  );
}
