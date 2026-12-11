import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";

async function Redirector(): Promise<null> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  redirect(user ? "/my-events" : "/login");
}

export default function Home() {
  return (
    <Suspense>
      <Redirector />
    </Suspense>
  );
}
