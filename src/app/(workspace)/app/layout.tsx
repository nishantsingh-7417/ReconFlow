import { requireWorkspace } from "@/lib/db/session";
import { Shell } from "@/components/layout/shell";
export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, snapshot } = await requireWorkspace();
  return (
    <Shell
      session={session}
      notificationCount={
        snapshot.discrepancies.filter(
          (x) => !["resolved", "dismissed", "accepted"].includes(x.status),
        ).length
      }
    >
      {children}
    </Shell>
  );
}
