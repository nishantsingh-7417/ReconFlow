import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/db/session";
import { Dashboard } from "@/features/dashboard/dashboard";
import { Masters } from "@/features/masters/masters";
import { JobList, ReconciliationList } from "@/features/operations/jobs";
import {
  Registers,
  Invoices,
  Discrepancies,
  SearchResults,
} from "@/features/operations/registers";
import { Admin } from "@/features/operations/admin";
import { Reports } from "@/features/operations/reports";
import { Documents } from "@/features/operations/documents";
import { ImportCenter } from "@/features/operations/import-center";
export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ module: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { module } = await params,
    { session, snapshot: s } = await requireWorkspace();
  const query = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [
      k,
      Array.isArray(v) ? v[0] : v,
    ]),
  );
  switch (module) {
    case "dashboard":
      return <Dashboard s={s} filters={query} />;
    case "vendors":
    case "materials":
    case "processes":
    case "units":
    case "agreements":
      return <Masters s={s} module={module} params={query} />;
    case "jobs":
      return <JobList s={s} params={query} />;
    case "issues":
    case "receipts":
    case "ledger":
    case "quality":
    case "rework":
      return <Registers s={s} module={module} />;
    case "reconciliation":
      return <ReconciliationList s={s} params={query} />;
    case "invoices":
      return <Invoices s={s} params={query} />;
    case "discrepancies":
      return <Discrepancies s={s} params={query} />;
    case "search":
      return <SearchResults s={s} q={query.q ?? ""} />;
    case "settings":
    case "team":
    case "audit":
    case "profile":
      return <Admin s={s} session={session} module={module} />;
    case "reports":
      return <Reports s={s} params={query} />;
    case "documents":
      return <Documents s={s} />;
    case "imports":
      return <ImportCenter s={s} />;
    default:
      notFound();
  }
}
