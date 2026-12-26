import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
export const supabaseConfigured = () =>
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
export async function supabase() {
  if (!supabaseConfigured()) throw new Error("Supabase is not configured");
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (items) => {
          try {
            for (const item of items)
              jar.set(item.name, item.value, item.options);
          } catch {
            /* Server Components cannot mutate cookies; proxy refreshes sessions. */
          }
        },
      },
    },
  );
}
