import { BasicForm, Field, Hidden } from "@/components/ui/form";
import { authAction } from "@/app/actions";
export default function Reset() {
  return (
    <>
      <h1>Set a new password</h1>
      <p className="text-slate-500 mb-6">
        Use the recovery link from your email to complete this step.
      </p>
      <BasicForm action={authAction} submit="Save password">
        <Hidden name="kind" value="reset" />
        <Field
          name="password"
          label="New password"
          type="password"
          required
          help="At least 8 characters."
        />
      </BasicForm>
    </>
  );
}
