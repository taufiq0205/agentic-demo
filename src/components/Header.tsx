import Link from "next/link";
import { createServerClient } from "@/lib/supabase/server";
import NotificationBell from "@/components/NotificationBell";

export default async function Header() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let organiserStatus: string = "none";
  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("organiser_status")
      .eq("id", user.id)
      .maybeSingle();
    organiserStatus = data?.organiser_status ?? "none";
  }

  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-5xl items-center gap-4 p-4">
        <Link href="/" className="font-semibold">
          Student Events
        </Link>
        {user && (
          <>
            <Link href="/events">Events</Link>
            <Link href="/my-events">My events</Link>
            {(organiserStatus === "approved" || organiserStatus === "revoked") && (
              <Link href="/organiser">Organiser</Link>
            )}
            <div className="ml-auto">
              <NotificationBell />
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
