import Link from "next/link";
import { BasicForm, Field, Hidden } from "@/components/ui/form";
import { authAction } from "@/app/actions";
export default function Forgot() {
  return (
    <>
      <h1>Reset your password</h1>
      <p className="text-slate-500 mb-6">
        We will send a password recovery link to your email.
      </p>
      <BasicForm action={authAction} submit="Send recovery link">
        <Hidden name="kind" value="forgot" />
        <Field name="email" type="email" label="Email address" required />
      </BasicForm>
      <Link href="/login" className="text-link mt-4">
        Return to sign in
      </Link>
    </>
  );
}
