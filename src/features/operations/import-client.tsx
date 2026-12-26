"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { parseImport, confirmImport, type Preview } from "./import-actions";
import {
  importFields as fields,
  importLabels,
  aliases,
  type ImportKind,
} from "./import-config";
export function ImportClient({ organizationId }: { organizationId: string }) {
  const [kind, setKind] = useState<ImportKind>("vendor"),
    [preview, setPreview] = useState<Preview | null>(null),
    [sheetIndex, setSheetIndex] = useState(0),
    [mapping, setMapping] = useState<Record<string, number>>({}),
    [message, setMessage] = useState<{ error?: string; success?: string }>({}),
    [pending, start] = useTransition();
  function auto(p: Preview, index: number, k: ImportKind) {
    setMapping(
      Object.fromEntries(
        fields[k]
          .map(([key, label]) => [
            key,
            p.sheets[index]?.headers.findIndex((h) =>
              [label.toLowerCase(), key, ...(aliases[key] ?? [])].includes(
                h.toLowerCase().trim(),
              ),
            ) ?? -1,
          ])
          .filter(([, index]) => Number(index) >= 0),
      ),
    );
  }
  const sheet = preview?.sheets[sheetIndex];
  return (
    <div className="space-y-4">
      <label className="field">
        Import type
        <select
          className="field-control"
          value={kind}
          onChange={(e) => {
            const k = e.target.value as typeof kind;
            setKind(k);
            if (preview) auto(preview, sheetIndex, k);
          }}
        >
          {Object.entries(importLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <form
        action={(form) =>
          start(async () => {
            setMessage({});
            const p = await parseImport(form);
            setPreview(p);
            setSheetIndex(0);
            if (p.error) setMessage({ error: p.error });
            else auto(p, 0, kind);
          })
        }
        className="space-y-3"
      >
        <label className="field">
          Spreadsheet
          <input
            name="file"
            type="file"
            accept=".xlsx,.csv"
            required
            className="field-control h-auto"
          />
        </label>
        <Button disabled={pending} type="submit">
          {pending ? "Processing…" : "Preview spreadsheet"}
        </Button>{" "}
        <a
          className="text-link ml-2"
          href={"/api/export?report=template_" + kind + "&format=xlsx"}
        >
          Download sample template
        </a>
      </form>
      {sheet && preview && (
        <div className="space-y-4 pt-4 border-t border-slate-200">
          <label className="field">
            Select sheet
            <select
              className="field-control"
              value={sheetIndex}
              onChange={(e) => {
                const i = Number(e.target.value);
                setSheetIndex(i);
                auto(preview, i, kind);
              }}
            >
              {preview.sheets.map((s, i) => (
                <option key={s.name} value={i}>
                  {s.name} ({s.rows.length} rows)
                </option>
              ))}
            </select>
          </label>
          <h3 className="font-semibold text-sm">Map spreadsheet columns</h3>
          <div className="form-grid">
            {fields[kind].map(([key, label]) => (
              <label key={key} className="field">
                {label}
                <select
                  className="field-control"
                  value={mapping[key] ?? -1}
                  onChange={(e) => {
                    const i = Number(e.target.value);
                    setMapping((old) => {
                      const copy = { ...old };
                      if (i < 0) delete copy[key];
                      else copy[key] = i;
                      return copy;
                    });
                  }}
                >
                  <option value={-1}>Unmapped</option>
                  {sheet.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || "Column " + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <h3 className="font-semibold text-sm">
            Preview · first {Math.min(sheet.rows.length, 10)} of{" "}
            {sheet.rows.length} rows
          </h3>
          <div className="table-scroll border border-slate-200 rounded">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  {sheet.headers.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.slice(0, 10).map((r) => (
                  <tr key={r.row_number}>
                    <td>{r.row_number}</td>
                    {r.cells.map((c, i) => (
                      <td key={i}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            disabled={pending || !!message.success}
            onClick={() =>
              start(async () =>
                setMessage(
                  await confirmImport({
                    kind,
                    fileName: preview.fileName,
                    digest: preview.digest,
                    organizationId,
                    sheet,
                    mapping,
                  }),
                ),
              )
            }
          >
            {pending
              ? "Validating…"
              : "Validate and import " + sheet.rows.length + " rows"}
          </Button>
        </div>
      )}
      {message.error && (
        <div className="feedback error" role="alert">
          {message.error}
        </div>
      )}
      {message.success && (
        <div className="feedback success" role="status">
          {message.success}
        </div>
      )}
    </div>
  );
}
