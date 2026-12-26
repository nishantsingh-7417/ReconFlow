import { BasicForm, Field } from "@/components/ui/form";
import { PageHeading, Panel, DataTable, TextLink } from "@/components/ui/data";
import type { Snapshot } from "@/lib/db/types";
import { uploadDocument } from "./document-actions";
import { dateLabel } from "@/lib/format";
import { options } from "@/features/masters/masters";
export function Documents({ s }: { s: Snapshot }) {
  return (
    <>
      <PageHeading
        title="Documents"
        description="Store and retrieve private supporting records for job work orders."
      />
      <div className={s.role === "viewer" ? "space-y-4" : "two-column"}>
        <Panel title="Organization documents">
          <DataTable
            headers={["Filename", "Job order", "Size", "Uploaded"]}
            rows={s.documents.map((d) => [
              <a
                key={d.id}
                className="text-link"
                href={"/api/documents/" + d.id}
              >
                {d.name}
              </a>,
              d.job_order_id ? (
                <TextLink key={d.id + "j"} href={"/app/jobs/" + d.job_order_id}>
                  {s.job_orders.find((j) => j.id === d.job_order_id)?.number}
                </TextLink>
              ) : (
                "—"
              ),
              Math.ceil(Number(d.size_bytes) / 1024) + " KB",
              dateLabel(d.created_at),
            ])}
          />
        </Panel>
        {s.role !== "viewer" && (
          <Panel
            title="Upload document"
            description="PDF, images, XLSX, or CSV files up to 3 MB."
          >
            <div className="panel-body">
              <BasicForm action={uploadDocument} submit="Upload document">
                <Field
                  name="job_order_id"
                  label="Related job order"
                  options={options(s.job_orders, (j) => j.number)}
                />
                <label className="field">
                  Document
                  <input
                    name="file"
                    className="field-control h-auto"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv"
                    required
                  />
                </label>
              </BasicForm>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
