import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { getSession, rpc } from "@/lib/db/session";
import type { Snapshot } from "@/lib/db/types";
import { can } from "@/domain/permissions/roles";
import {
  importFields,
  importLabels,
  type ImportKind,
} from "@/features/operations/import-config";
import { balances } from "@/domain/reconciliation/balances";
import { quantity, money, dateLabel, title } from "@/lib/format";

type Cell = string | number | null | undefined;
type Report = {
  name: string;
  headers: string[];
  rows: Cell[][];
  subtitle?: string;
  qr?: string;
};
function reportData(
  s: Snapshot,
  key: string,
  p: URLSearchParams,
): Report | null {
  const id = p.get("id");
  const job = (id: string) => s.job_orders.find((j) => j.id === id);
  const vendor = (id: string) => s.vendors.find((v) => v.id === id)?.name;
  const process = (id: string) => s.processes.find((v) => v.id === id)?.name;
  const material = (id: string) => s.materials.find((v) => v.id === id)?.name;
  const unit = (id: string) => s.units.find((v) => v.id === id)?.code ?? "";
  const lines = s.job_order_lines;
  const applicable = s.job_orders.filter(
    (j) =>
      (!p.get("vendor") || j.vendor_id === p.get("vendor")) &&
      (!p.get("process") || j.process_id === p.get("process")) &&
      (!p.get("from") || j.issue_date >= p.get("from")!) &&
      (!p.get("to") || j.issue_date <= p.get("to")!),
  );
  const ids = new Set(applicable.map((j) => j.id));
  const filtered = balances(s).filter(
    (r) => ids.has(r.job.id) && (!p.get("unit") || r.unit === p.get("unit")),
  );
  const lineIds = new Set(filtered.map((r) => r.line.id));
  const line = (id: string) => lines.find((l) => l.id === id)!;
  if (key === "template_vendor")
    return {
      name: "Vendor master template",
      headers: [
        "Vendor code",
        "Company name",
        "Contact person",
        "Mobile number",
        "Email",
        "City",
        "State",
        "GSTIN",
      ],
      rows: [
        [
          "V-001",
          "Fictional Dye Works",
          "Example contact",
          "",
          "",
          "Ludhiana",
          "Punjab",
          "",
        ],
      ],
    };
  if (key === "template_material")
    return {
      name: "Material master template",
      headers: [
        "Material code",
        "Material name",
        "Category",
        "Base unit",
        "Standard material value",
      ],
      rows: [["MAT-001", "Cotton jersey", "Greige fabric", "kg", "350"]],
    };
  if (key.startsWith("template_") && key.slice(9) in importFields) {
    const kind = key.slice(9) as ImportKind;
    return {
      name: importLabels[kind] + " template",
      headers: importFields[kind].map((f) => f[1]),
      rows: [],
    };
  }
  if (key === "vendors")
    return {
      name: "Vendor master",
      headers: [
        "Code",
        "Company",
        "Contact",
        "Phone",
        "City",
        "State",
        "Rate",
        "Status",
      ],
      rows: s.vendors.map((v) => [
        v.code,
        v.name,
        v.contact,
        v.phone,
        v.city,
        v.state,
        money(v.default_rate),
        v.archived ? "Archived" : "Active",
      ]),
    };
  if (key === "materials")
    return {
      name: "Material master",
      headers: ["Code", "Name", "Category", "Unit", "Value", "Status"],
      rows: s.materials.map((m) => [
        m.code,
        m.name,
        m.category,
        unit(m.unit_id),
        money(m.material_value),
        m.archived ? "Archived" : "Active",
      ]),
    };
  if (key === "job") {
    const j = s.job_orders.find((j) => j.id === id);
    if (!j) return null;
    return {
      name: j.number,
      subtitle:
        "Job work order | " +
        vendor(j.vendor_id) +
        " | " +
        process(j.process_id) +
        " | Delivery " +
        dateLabel(j.due_date),
      headers: [
        "Material",
        "Lot",
        "Planned",
        "Unit",
        "Processing rate",
        "Allowed loss",
      ],
      rows: lines
        .filter((l) => l.job_order_id === j.id)
        .map((l) => [
          material(l.material_id),
          l.lot,
          quantity(l.planned_quantity),
          unit(l.unit_id),
          money(l.rate),
          quantity(l.allowed_loss) + "%",
        ]),
      qr: j.id,
    };
  }
  if (key === "challan") {
    const h = s.material_issues.find((x) => x.id === id);
    if (!h) return null;
    const j = job(h.job_order_id)!;
    return {
      name: h.number,
      subtitle:
        "Operational material issue challan | " +
        vendor(j.vendor_id) +
        " | " +
        j.number +
        " | " +
        dateLabel(h.posted_on),
      headers: [
        "Material",
        "Lot",
        "Quantity",
        "Unit",
        "Vehicle",
        "Transporter",
      ],
      rows: s.material_issue_lines
        .filter((x) => x.issue_id === h.id)
        .map((x) => [
          material(line(x.job_line_id).material_id),
          line(x.job_line_id).lot,
          quantity(x.quantity),
          unit(line(x.job_line_id).unit_id),
          h.vehicle,
          h.transporter,
        ]),
      qr: h.id,
    };
  }
  if (key === "jobs")
    return {
      name: "Job order summary",
      headers: [
        "Order",
        "Vendor",
        "Process",
        "Issue date",
        "Due date",
        "Status",
      ],
      rows: applicable.map((j) => [
        j.number,
        vendor(j.vendor_id),
        process(j.process_id),
        dateLabel(j.issue_date),
        dateLabel(j.due_date),
        title(j.status),
      ]),
    };
  if (key === "issues")
    return {
      name: "Material issue register",
      headers: ["Challan", "Job", "Date", "Material", "Quantity", "Unit"],
      rows: s.material_issue_lines
        .filter((x) => lineIds.has(x.job_line_id))
        .map((x) => {
          const h = s.material_issues.find((i) => i.id === x.issue_id)!;
          return [
            h.number,
            job(h.job_order_id)?.number,
            dateLabel(h.posted_on),
            material(line(x.job_line_id).material_id),
            quantity(x.quantity),
            unit(line(x.job_line_id).unit_id),
          ];
        }),
    };
  if (key === "receipts" || key === "quality")
    return {
      name:
        key === "quality" ? "Rejected material" : "Material receipt register",
      headers: [
        "Receipt",
        "Job",
        "Date",
        "Quantity",
        "Accepted",
        "Rejected",
        "Rework",
        "Unit",
      ],
      rows: s.material_receipt_lines
        .filter(
          (x) =>
            lineIds.has(x.job_line_id) &&
            (key !== "quality" || Number(x.rejected) > 0),
        )
        .map((x) => {
          const h = s.material_receipts.find((i) => i.id === x.receipt_id)!;
          return [
            h.number,
            job(h.job_order_id)?.number,
            dateLabel(h.posted_on),
            quantity(x.quantity),
            quantity(x.accepted),
            quantity(x.rejected),
            quantity(x.rework),
            unit(line(x.job_line_id).unit_id),
          ];
        }),
    };
  if (key === "ledger" || key === "rework")
    return {
      name: key === "ledger" ? "Material ledger" : "Rework and returns",
      headers: ["Date", "Job", "Movement", "Quantity", "Unit", "Source"],
      rows: s.material_ledger
        .filter(
          (x) =>
            lineIds.has(x.job_line_id) &&
            (key !== "rework" ||
              ["rework_issue", "unused_return", "scrap_return"].includes(
                x.movement_type,
              )),
        )
        .map((x) => [
          dateLabel(x.posted_on),
          job(line(x.job_line_id).job_order_id)?.number,
          title(x.movement_type),
          quantity(x.quantity),
          unit(line(x.job_line_id).unit_id),
          x.source_id,
        ]),
    };
  if (key === "invoices") {
    if (!can.finance(s.role)) return null;
    return {
      name: "Vendor invoice reconciliation",
      headers: [
        "Invoice",
        "Vendor",
        "Job",
        "Pre-tax",
        "Expected",
        "Exposure",
        "Status",
      ],
      rows: s.vendor_invoices
        .filter((i) => ids.has(i.job_order_id))
        .map((i) => {
          const l = s.vendor_invoice_lines.find((x) => x.invoice_id === i.id)!;
          return [
            i.number,
            vendor(i.vendor_id),
            job(i.job_order_id)?.number,
            money(l.pretax),
            money(l.expected),
            money(l.exposure),
            title(i.approval_status),
          ];
        }),
    };
  }
  if (key === "discrepancies")
    return {
      name: "Discrepancy summary",
      headers: ["Reference", "Job", "Type", "Exposure", "Severity", "Status"],
      rows: s.discrepancies
        .filter((x) => ids.has(x.job_order_id))
        .map((x) => [
          x.reference,
          job(x.job_order_id)?.number,
          x.type,
          money(x.exposure),
          title(x.severity),
          title(x.status),
        ]),
    };
  if (
    [
      "reconciliation",
      "loss",
      "process_loss",
      "outstanding",
      "ageing",
    ].includes(key)
  ) {
    const rows = filtered
      .filter(
        (r) => !["loss", "process_loss"].includes(key) || r.excessLoss?.gt(0),
      )
      .filter(
        (r) => !["outstanding", "ageing"].includes(key) || r.outstanding.gt(0),
      );
    return {
      name: title(
        key === "reconciliation"
          ? "Material reconciliation"
          : key === "loss"
            ? "Excess loss"
            : key === "ageing"
              ? "Pending material ageing"
              : key,
      ),
      headers: [
        "Job",
        "Vendor",
        "Process",
        "Unit",
        "Issued",
        "Received",
        "Pending",
        "Actual loss",
        "Allowed",
        "Excess",
        "Exposure",
        ...(key === "ageing" ? ["Ageing bucket"] : []),
      ],
      rows: rows.map((r) => {
        const age = Math.max(
          0,
          Math.floor(
            (Date.now() - new Date(r.job.issue_date).getTime()) / 86400000,
          ),
        );
        const bucket =
          age <= 7
            ? "0–7"
            : age <= 15
              ? "8–15"
              : age <= 30
                ? "16–30"
                : age <= 60
                  ? "31–60"
                  : age <= 90
                    ? "61–90"
                    : "Above 90";
        return [
          r.job.number,
          vendor(r.job.vendor_id),
          process(r.job.process_id),
          r.unit,
          quantity(r.issued.plus(r.reworkIssued)),
          quantity(r.received),
          quantity(r.outstanding),
          r.actualLoss ? quantity(r.actualLoss) : "—",
          quantity(r.allowedLoss),
          r.excessLoss ? quantity(r.excessLoss) : "—",
          r.exposure ? money(r.exposure) : "—",
          ...(key === "ageing" ? [bucket] : []),
        ];
      }),
    };
  }
  return null;
}
const safe = (value: Cell) => {
  const s = String(value ?? "");
  return /^[\s]*[=+\-@]/.test(s) ? "'" + s : s;
};
const pdfText = (v: Cell) =>
  String(v ?? "")
    .replaceAll("₹", "INR ")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replace(/[^\x20-\x7e]/g, "?");
async function makePdf(s: Snapshot, report: Report) {
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const landscape = report.headers.length > 8;
  const width = landscape ? 842 : 595,
    height = landscape ? 595 : 842,
    margin = 32,
    col = (width - 2 * margin) / report.headers.length;
  let page = pdf.addPage([width, height]),
    y = height - margin;
  const draw = (
    text: string,
    x: number,
    at: number,
    size = 9,
    isBold = false,
  ) => {
    const f = isBold ? bold : font;
    let value = pdfText(text);
    while (f.widthOfTextAtSize(value, size) > col - 5 && value.length > 1)
      value = value.slice(0, -1);
    page.drawText(value, {
      x,
      y: at,
      size,
      font: f,
      color: rgb(0.1, 0.15, 0.23),
    });
  };
  const heading = () => {
    page.drawText("ReconFlow", {
      x: margin,
      y: y - 8,
      size: 19,
      font: bold,
      color: rgb(0.15, 0.39, 0.92),
    });
    y -= 31;
    page.drawText(pdfText(s.organization.name).slice(0, 65), {
      x: margin,
      y,
      size: 13,
      font: bold,
    });
    y -= 20;
    page.drawText(pdfText(report.name), { x: margin, y, size: 13, font: bold });
    y -= 18;
    if (report.subtitle) {
      page.drawText(pdfText(report.subtitle).slice(0, 115), {
        x: margin,
        y,
        size: 9,
        font,
      });
      y -= 17;
    }
    y -= 8;
    page.drawRectangle({
      x: margin,
      y: y - 7,
      width: width - margin * 2,
      height: 21,
      color: rgb(0.93, 0.95, 0.98),
    });
    report.headers.forEach((h, i) => draw(h, margin + 2 + i * col, y, 8, true));
    y -= 23;
  };
  heading();
  for (const row of report.rows) {
    if (y < margin + 30) {
      page = pdf.addPage([width, height]);
      y = height - margin;
      heading();
    }
    row.forEach((v, i) => draw(pdfText(v), margin + 2 + i * col, y, 8));
    page.drawLine({
      start: { x: margin, y: y - 5 },
      end: { x: width - margin, y: y - 5 },
      thickness: 0.4,
      color: rgb(0.89, 0.92, 0.95),
    });
    y -= 17;
  }
  if (report.qr) {
    const q = await QRCode.toDataURL("ReconFlow:" + report.qr, {
      margin: 1,
      width: 120,
    });
    const img = await pdf.embedPng(q);
    page.drawImage(img, { x: margin, y: margin + 15, width: 66, height: 66 });
    page.drawText("Operational document reference", {
      x: margin + 75,
      y: margin + 30,
      font,
      size: 9,
    });
  }
  return pdf.save();
}
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.organization)
    return new Response("Unauthorized", { status: 401 });
  const s = await rpc<Snapshot>(session.demo, "rf_snapshot", [
    session.organization.id,
  ]);
  const p = new URL(request.url).searchParams,
    report = reportData(s, p.get("report") ?? "reconciliation", p);
  if (!report) return new Response("Report unavailable", { status: 404 });
  const format = p.get("format") === "pdf" ? "pdf" : "xlsx",
    filename = report.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  let data: Uint8Array;
  if (format === "pdf") data = await makePdf(s, report);
  else {
    const workbook = new ExcelJS.Workbook(),
      sheet = workbook.addWorksheet("ReconFlow");
    sheet.addRow(report.headers);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };
    for (const row of report.rows) sheet.addRow(row.map(safe));
    sheet.columns.forEach((c) => {
      c.width = 22;
    });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: report.headers.length },
    };
    data = new Uint8Array(await workbook.xlsx.writeBuffer());
  }
  return new Response(new Uint8Array(data).buffer, {
    headers: {
      "Content-Type":
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=" + filename + "." + format,
      "Cache-Control": "private, no-store",
    },
  });
}
