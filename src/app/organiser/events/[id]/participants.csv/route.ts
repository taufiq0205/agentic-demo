import { createServerClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { utcToKlInput } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const klStamp = (iso: string) => utcToKlInput(iso).replace("T", " ");

export async function GET(
  _request: Request,
  { params }: RouteContext<"/organiser/events/[id]/participants.csv">,
) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });

  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc("get_participants", { p_event_id: id });
  if (error) {
    const missing = error.message === "not_found" || error.message === "not_approved";
    return new Response(missing ? "Not found" : "Server error", { status: missing ? 404 : 500 });
  }

  const csv = toCsv([
    ["Name", "Email", "Registered at"],
    ...data.map((r) => [r.display_name, r.email, klStamp(r.registered_at)]),
  ]);
  const today = klStamp(new Date().toISOString()).slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="participants-${id}-${today}.csv"`,
    },
  });
}
