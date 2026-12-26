import { Workflow } from "lucide-react";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Workflow size={23} strokeWidth={2.2} />
      </span>
      <span>
        Recon<span className="text-blue-600">Flow</span>
        <small>WORKSPACE</small>
      </span>
    </div>
  );
}
