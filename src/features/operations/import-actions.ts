"use server";
import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import { requireSession, rpc } from "@/lib/db/session";
import { can } from "@/domain/permissions/roles";
import { validateCommand } from "@/lib/validation/commands";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Readable } from "node:stream";
import { importFields } from "./import-config";
import type { Snapshot } from "@/lib/db/types";
export type ParsedSheet = {
  name: string;
  headers: string[];
  rows: { row_number: number; cells: string[] }[];
};
export type Preview = {
  fileName: string;
  digest: string;
  sheets: ParsedSheet[];
  error?: string;
};
export async function parseImport(form: FormData): Promise<Preview> {
  const session = await requireSession();
  const empty = { fileName: "", digest: "", sheets: [] };
  if (!session.organization || !can.master(session.organization.role))
    return { ...empty, error: "Import permission is required." };
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    file.size > 3 * 1024 * 1024 ||
    file.size === 0 ||
    !/\.(xlsx|csv)$/i.test(file.name)
  )
    return { ...empty, error: "Choose an XLSX or CSV file under 3 MB." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer()),
      workbook = new ExcelJS.Workbook();
    if (file.name.toLowerCase().endsWith(".csv"))
      await workbook.csv.read(Readable.from(bytes));
    else await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    const sheets: ParsedSheet[] = [];
    for (const sheet of workbook.worksheets.slice(0, 20)) {
      if (sheet.rowCount > 501 || sheet.columnCount > 60)
        throw new Error(
          "Each sheet must have at most 500 data rows and 60 columns.",
        );
      const texts = (row: ExcelJS.Row) =>
        Array.from({ length: sheet.columnCount }, (_, i) => {
          const v = row.getCell(i + 1).value;
          if (
            v &&
            typeof v === "object" &&
            ("formula" in v || "sharedFormula" in v)
          )
            throw new Error(
              "Formula cells are unsupported. Paste values before importing.",
            );
          return v instanceof Date
            ? v.toISOString().slice(0, 10)
            : row
                .getCell(i + 1)
                .text.trim()
                .slice(0, 3000);
        });
      const headers = texts(sheet.getRow(1)),
        rows: ParsedSheet["rows"] = [];
      sheet.eachRow((row, index) => {
        if (index > 1) {
          const cells = texts(row);
          if (cells.some(Boolean)) rows.push({ row_number: index, cells });
        }
      });
      if (rows.length) sheets.push({ name: sheet.name, headers, rows });
    }
    if (!sheets.length) throw new Error("File contains no data rows.");
    return {
      fileName: file.name,
      digest: createHash("sha256").update(bytes).digest("hex"),
      sheets,
    };
  } catch (e) {
    return {
      ...empty,
      error: e instanceof Error ? e.message : "Unable to parse the file.",
    };
  }
}
export async function confirmImport(input: {
  kind: string;
  fileName: string;
  digest: string;
  organizationId: string;
  sheet: ParsedSheet;
  mapping: Record<string, number>;
}) {
  const session = await requireSession();
  if (
    !session.organization ||
    session.organization.id !== input.organizationId ||
    !can.master(session.organization.role)
  )
    return { error: "Import permission is required." };
  try {
    const parsed = z
      .object({
        kind: z.enum([
          "vendor",
          "material",
          "agreement",
          "job",
          "issue",
          "receipt",
          "invoice",
        ]),
        fileName: z.string().max(255),
        digest: z.string().regex(/^[a-f0-9]{64}$/),
        organizationId: z.uuid(),
        sheet: z.object({
          name: z.string(),
          headers: z.array(z.string()).max(60),
          rows: z
            .array(
              z.object({
                row_number: z.number().int().positive(),
                cells: z.array(z.string()).max(60),
              }),
            )
            .min(1)
            .max(500),
        }),
        mapping: z.record(z.string(), z.number().int().min(0).max(59)),
      })
      .parse(input);
    const s = await rpc<Snapshot>(session.demo, "rf_snapshot", [
      session.organization.id,
    ]);
    const norm = (v: string | undefined | null) =>
      v?.normalize("NFKC").trim().toLowerCase() ?? "";
    const match = <T extends { id: string }>(
      values: T[],
      key: string | undefined,
      labels: (v: T) => (string | undefined | null)[],
      label: string,
    ) => {
      if (!key) throw new Error("Missing " + label);
      const matched = values.filter((v) =>
        labels(v).some((x) => norm(x) === norm(key)),
      );
      if (matched.length !== 1)
        throw new Error("Unknown or ambiguous " + label + ": " + key);
      return matched[0];
    };
    const rows = parsed.sheet.rows.map((row) => {
      const source = Object.fromEntries(
        row.cells.map((value, i) => [
          String(i) + ": " + parsed.sheet.headers[i],
          value,
        ]),
      );
      const data: Record<string, string> = {};
      const supported = new Set<string>(
        importFields[parsed.kind].map((f) => f[0]),
      );
      for (const [field, index] of Object.entries(parsed.mapping))
        if (supported.has(field) && row.cells[index])
          data[field] = row.cells[index];
      try {
        const kind = parsed.kind;
        const external =
          kind === "invoice" ? data.number : data.external_reference;
        if (kind === "material" || kind === "agreement" || data.unit_id) {
          data.unit_id = match(
            s.units,
            data.unit_id,
            (u) => [u.code, u.name],
            "unit",
          ).id;
        }
        if (kind === "job" || kind === "agreement") {
          data.vendor_id = match(
            s.vendors.filter((v) => !v.archived),
            data.vendor_id,
            (v) => [v.code, v.name],
            "vendor",
          ).id;
          data.process_id = match(
            s.processes.filter((p) => !p.archived),
            data.process_id,
            (p) => [p.name],
            "process",
          ).id;
          data.material_id = match(
            s.materials.filter((m) => !m.archived),
            data.material_id,
            (m) => [
              m.code,
              m.name,
              ...(s.material_aliases ?? [])
                .filter((a) => a.material_id === m.id)
                .map((a) => a.alias),
            ],
            "material",
          ).id;
        }
        if (kind === "job") {
          data.priority = "normal";
          data.allowed_gain ??= "0";
          data.billing_basis ??= "accepted";
        }
        if (kind === "agreement") {
          data.additional_charges ??= "0";
          data.billing_basis ??= "accepted";
        }
        if (["issue", "receipt", "invoice"].includes(kind)) {
          const job = match(
            s.job_orders,
            data.job_id,
            (j) => [j.number, j.external_reference],
            "job order",
          );
          data.job_id = job.id;
          const lines = s.job_order_lines.filter(
            (l) => l.job_order_id === job.id,
          );
          const material = data.material_id
            ? match(
                s.materials,
                data.material_id,
                (m) => [m.code, m.name],
                "material",
              )
            : null;
          const matching = material
            ? lines.filter((l) => l.material_id === material.id)
            : lines;
          if (matching.length !== 1)
            throw new Error(
              "Select the material code for an unambiguous job line",
            );
          data.line_id = matching[0].id;
        }
        if (kind === "receipt")
          for (const field of [
            "accepted",
            "rejected",
            "rework",
            "pending_inspection",
            "unused",
            "scrap",
          ])
            data[field] ??= "0";
        if (kind === "invoice") {
          data.additional_charges ??= "0";
          data.tax ??= "0";
        }
        if (data.billing_basis)
          data.billing_basis = norm(data.billing_basis)
            .replaceAll(" quantity", "")
            .replaceAll(" ", "_");
        if (kind === "vendor" || kind === "material") {
          const existing = kind === "vendor" ? s.vendors : s.materials;
          if (existing.some((x) => norm(x.code) === norm(data.code)))
            throw new Error("Code already exists.");
        }
        if (["job", "issue", "receipt", "invoice"].includes(kind) && !external)
          throw new Error("Source document reference is required.");
        return {
          row_number: row.row_number,
          source,
          external_reference: external ?? null,
          data: validateCommand(kind, data),
        };
      } catch (e) {
        throw new Error(
          "Row " +
            row.row_number +
            ": " +
            (e instanceof Error ? e.message : "Invalid values"),
        );
      }
    });
    await rpc(session.demo, "rf_import_batch", [
      session.organization.id,
      parsed.kind,
      parsed.fileName,
      createHash("sha256")
        .update(parsed.digest + ":" + parsed.sheet.name)
        .digest("hex"),
      rows,
    ]);
    revalidatePath("/app", "layout");
    return { success: rows.length + " records imported." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed." };
  }
}
