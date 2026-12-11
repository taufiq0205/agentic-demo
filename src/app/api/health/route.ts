import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const NIL_UUID = "00000000-0000-0000-0000-000000000000";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    // A plain anon client with no session: this only has to wake the database.
    const supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const { error } = await supabase.rpc("get_public_event", { p_event_id: NIL_UUID });
    if (error) throw error;
    return new Response("ok", { status: 200 });
  } catch {
    return new Response("unhealthy", { status: 500 });
  }
}
