import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";
import { BasicForm, Field, Hidden } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { authAction, enterDemo } from "@/app/actions";
import { demoEnabled } from "@/lib/db/demo";
import { supabaseConfigured } from "@/lib/supabase/server";
export default function Login() {
  const configured = supabaseConfigured();
  return (
    <>
      <h1>Welcome to ReconFlow</h1>
      <p className="text-slate-500 mb-6">
        Sign in to manage your manufacturing operations.
      </p>
      {configured ? (
        <>
          <BasicForm action={authAction} submit="Sign in">
            <Hidden name="kind" value="login" />
            <Field name="email" label="Email address" type="email" required />
            <Field name="password" label="Password" type="password" required />
            <Link href="/forgot-password" className="text-link">
              Forgot password?
            </Link>
          </BasicForm>
          <p className="mt-5 text-sm text-slate-500">
            New to ReconFlow?{" "}
            <Link href="/signup" className="text-link">
              Create an account
            </Link>
          </p>
        </>
      ) : (
        <div className="feedback error">
          Connect your Supabase project to enable account registration and
          login.
        </div>
      )}
      {demoEnabled() && (
        <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center gap-2 text-blue-700 font-semibold text-sm">
            <FlaskConical size={17} /> Local demo workspace
          </div>
          <p className="text-xs text-slate-600 mt-2 mb-3">
            Explore fictional Punjab Knitwear Industries data. Changes persist
            locally on this computer.
          </p>
          <form action={enterDemo}>
            <Button type="submit" variant="outline" className="w-full">
              Open demo workspace <ArrowRight size={16} />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
