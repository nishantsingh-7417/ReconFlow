"use client";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="panel panel-body">
      <div className="flex items-center gap-3 mb-3">
        <AlertCircle className="text-red-600" size={21} />
        <h1 className="text-lg font-semibold">Unable to load the workspace</h1>
      </div>
      <p className="text-sm text-slate-600 mb-4">
        Check your connection and try again.
      </p>
      <Button onClick={reset}>Retry</Button>
    </section>
  );
}
