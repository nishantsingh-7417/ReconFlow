import { PageHeading, Panel, DataTable } from "@/components/ui/data";
import type { Snapshot } from "@/lib/db/types";
import { can } from "@/domain/permissions/roles";
import { dateLabel } from "@/lib/format";
import { ImportClient } from "./import-client";
export function ImportCenter({ s }: { s: Snapshot }) {
  if (!can.master(s.role))
    return (
      <PageHeading
        title="Import Center"
        description="Import permission is required."
      />
    );
  return (
    <>
      <PageHeading
        title="Import Center"
        description="Preview, map and validate existing master and transaction registers before adding them to your organization."
      />
      <div className="two-column">
        <Panel
          title="Upload and map spreadsheet"
          description="XLSX or CSV · maximum 500 rows per sheet. Approve imported job orders before posting issue or receipt registers."
        >
          <div className="panel-body">
            <ImportClient organizationId={s.organization.id} />
          </div>
        </Panel>
        <Panel title="Import history">
          <DataTable
            headers={["File", "Type", "Imported on"]}
            rows={s.import_batches.map((b) => [
              b.file_name,
              b.kind,
              dateLabel(b.created_at),
            ])}
          />
        </Panel>
      </div>
    </>
  );
}
