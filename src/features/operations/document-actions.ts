"use server";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { requireSession, rpc } from "@/lib/db/session";
import { supabase } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { z } from "zod";
const types: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
};
export async function uploadDocument(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const org = session.organization;
  if (!org || org.role === "viewer")
    return { error: "Upload permission is required." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 3 * 1024 * 1024)
    return { error: "Choose a file under 3 MB." };
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "",
    mime = types[extension];
  if (!mime)
    return { error: "Supported file types are PDF, PNG, JPEG, XLSX and CSV." };
  const id = randomUUID(),
    storagePath = org.id + "/" + id + "." + extension;
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid =
    extension === "pdf"
      ? bytes.subarray(0, 5).toString() === "%PDF-"
      : extension === "png"
        ? bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : ["jpg", "jpeg"].includes(extension)
          ? bytes[0] === 255 && bytes[1] === 216
          : extension === "xlsx"
            ? bytes.subarray(0, 2).toString() === "PK"
            : !bytes.includes(0);
  if (!valid)
    return { error: "File contents do not match the selected file type." };
  const jobId = String(form.get("job_order_id") ?? "");
  const folder = path.resolve(
    process.env.RECONFLOW_DEMO_DIR ?? ".reconflow",
    "documents",
    org.id,
  );
  try {
    if (jobId) z.uuid().parse(jobId);
    if (session.demo) {
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, id + "." + extension), bytes, {
        flag: "wx",
      });
    } else {
      const client = await supabase();
      const { error } = await client.storage
        .from("reconflow-documents")
        .upload(storagePath, bytes, { contentType: mime, upsert: false });
      if (error) throw error;
    }
    await rpc(session.demo, "rf_command", [
      org.id,
      randomUUID(),
      "document",
      {
        id,
        storage_path: storagePath,
        content_type: mime,
        size_bytes: file.size,
        name: file.name.replace(/[\x00-\x1f]/g, "").slice(0, 255),
        job_order_id: jobId,
      },
    ]);
    revalidatePath("/app", "layout");
    return { success: "Document uploaded." };
  } catch (e) {
    if (session.demo)
      await unlink(path.join(folder, id + "." + extension)).catch(() => {});
    else {
      try {
        const client = await supabase();
        await client.storage.from("reconflow-documents").remove([storagePath]);
      } catch {}
    }
    return {
      error: e instanceof Error ? e.message : "Unable to upload the document.",
    };
  }
}
