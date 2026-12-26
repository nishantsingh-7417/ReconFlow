"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "./button";
import { runCommand, type ActionState } from "@/app/actions";

export function Field({
  name,
  label,
  type = "text",
  value,
  options,
  required = false,
  placeholder,
  help,
  step,
  min,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string | number | null;
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  step?: string;
  min?: string;
}) {
  const props = {
    name,
    required,
    defaultValue: value ?? "",
    className: "field-control",
  };
  return (
    <label className="field">
      <span>
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {options ? (
        <select {...props}>
          <option value="">Select {label.toLowerCase()}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} placeholder={placeholder} rows={3} />
      ) : (
        <input
          {...props}
          type={type}
          step={step}
          min={min}
          placeholder={placeholder}
        />
      )}
      {help && <small>{help}</small>}
    </label>
  );
}
export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}
export function ActionForm({
  children,
  action,
  submit = "Save",
  organizationId,
  requestId,
  successHref,
  compact = false,
}: {
  children: ReactNode;
  action: string;
  submit?: string;
  organizationId: string;
  requestId: string;
  successHref?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(runCommand, {});
  const [id, setId] = useState(requestId);
  useEffect(() => {
    if (state.success) {
      if (successHref) router.push(successHref.replace(":id", state.id ?? ""));
      else router.refresh();
    }
  }, [state, router, successHref]);
  return (
    <form
      action={dispatch}
      className={
        compact ? "inline-flex flex-wrap items-center gap-2" : "space-y-4"
      }
      onInput={() => {
        if (state.success) setId(crypto.randomUUID());
      }}
    >
      <Hidden name="request_id" value={id} />
      <Hidden name="action" value={action} />
      <Hidden name="organization_id" value={organizationId} />
      {children}
      {state.error && (
        <div role="alert" className="feedback error">
          <AlertCircle size={16} />
          {state.error}
        </div>
      )}
      {state.success && (
        <div role="status" className="feedback success">
          <CheckCircle2 size={16} />
          {state.success}
        </div>
      )}
      <Button
        disabled={pending || (!!state.success && id === requestId)}
        type="submit"
      >
        {pending && <Loader2 className="animate-spin" size={15} />}{" "}
        {pending ? "Saving…" : submit}
      </Button>
    </form>
  );
}
export function BasicForm({
  children,
  action,
  submit,
}: {
  children: ReactNode;
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  submit: string;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const { clearErrors } = useForm();
  return (
    <form action={dispatch} className="space-y-4" onInput={() => clearErrors()}>
      {children}
      {state.error && (
        <div role="alert" className="feedback error">
          {state.error}
        </div>
      )}
      {state.success && (
        <div role="status" className="feedback success">
          {state.success}
        </div>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Please wait…" : submit}
      </Button>
    </form>
  );
}
