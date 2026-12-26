import { Brand } from "@/components/layout/brand";
import { Boxes, ShieldCheck, ChartNoAxesCombined } from "lucide-react";
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="auth-shell">
      <main className="auth-main">
        <div className="auth-box">
          <Brand />
          {children}
        </div>
      </main>
      <aside className="auth-aside">
        <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold tracking-widest uppercase">
          <Boxes size={18} /> Material reconciliation
        </div>
        <h2>Every material movement accounted for.</h2>
        <p>
          Track job work from material dispatch to vendor billing. Bring
          production, quality and accounts together in one reliable workspace.
        </p>
        <div className="mt-10 space-y-5 text-sm">
          <div className="flex items-center gap-3">
            <ShieldCheck className="text-blue-300" size={20} />{" "}
            Organization-scoped records and audit history
          </div>
          <div className="flex items-center gap-3">
            <ChartNoAxesCombined className="text-blue-300" size={20} />{" "}
            Reconciliation with traceable quantities
          </div>
          <div className="flex items-center gap-3">
            <Boxes className="text-blue-300" size={20} /> Purchase and
            production teams in sync
          </div>
        </div>
      </aside>
    </div>
  );
}
