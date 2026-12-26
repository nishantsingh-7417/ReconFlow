import { getSession, rpc } from "@/lib/db/session";
import { supabase } from "@/lib/supabase/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Snapshot } from "@/lib/db/types";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session?.organization)
    return new Response("Unauthorized", { status: 401 });
  const { id } = await params,
    org = session.organization.id;
  const snapshot = await rpc<Snapshot>(session.demo, "rf_snapshot", [org]);
  const document = snapshot.documents.find((x) => x.id === id);
  if (!document || !document.storage_path.startsWith(org + "/"))
    return new Response("Document unavailable", { status: 404 });
  let bytes: Uint8Array;
  try {
    if (session.demo) {
      const folder = path.resolve(
        process.env.RECONFLOW_DEMO_DIR ?? ".reconflow",
        "documents",
      );
      const fullPath = path.resolve(folder, document.storage_path);
      if (!fullPath.startsWith(path.join(folder, org) + path.sep))
        return new Response("Document unavailable", { status: 404 });
      bytes = await readFile(fullPath);
    } else {
      const client = await supabase(),
        { data, error } = await client.storage
          .from("reconflow-documents")
          .download(document.storage_path);
      if (error || !data)
        return new Response("Document unavailable", { status: 404 });
      bytes = new Uint8Array(await data.arrayBuffer());
    }
    return new Response(new Uint8Array(bytes).buffer, {
      headers: {
        "Content-Type": document.content_type,
        "Content-Disposition":
          "attachment; filename*=UTF-8''" + encodeURIComponent(document.name),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Document unavailable", { status: 404 });
  }
}
