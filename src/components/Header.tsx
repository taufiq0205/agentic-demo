import Link from "next/link";
import { createServerClient } from "@/lib/supabase/server";
import Icon from "@/components/Icon";
import NavLinks from "@/components/NavLinks";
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
    <header className="sticky top-0 z-30 border-b bg-surface/80 backdrop-blur">
      <nav className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-4">
        <Link href="/" className="mr-3 flex shrink-0 items-center gap-2 font-semibold tracking-tight">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-white">
            <Icon name="calendar" />
          </span>
          <span className={user ? "sr-only sm:not-sr-only" : undefined}>Student Events</span>
        </Link>
        {user && (
          <>
            <NavLinks showOrganiser={organiserStatus === "approved" || organiserStatus === "revoked"} />
            <div className="ml-auto">
              <NotificationBell />
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
