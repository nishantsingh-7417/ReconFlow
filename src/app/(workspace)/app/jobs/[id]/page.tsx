import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/db/session";
import { JobDetail } from "@/features/operations/jobs";
export default async function JobPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ line?: string }>;
}) {
  const { id } = await params,
    { snapshot: s } = await requireWorkspace();
  const j = s.job_orders.find((x) => x.id === id);
  if (!j) notFound();
  return <JobDetail s={s} j={j} selectedLine={(await searchParams).line} />;
}
