"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks({ showOrganiser }: { showOrganiser: boolean }) {
  const pathname = usePathname();
  const links = [
    { href: "/events", label: "Events" },
    { href: "/my-events", label: "My events" },
    ...(showOrganiser ? [{ href: "/organiser", label: "Organiser" }] : []),
  ];

  return (
    <>
      {links.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-2.5 py-2 text-sm whitespace-nowrap transition-colors sm:px-3 ${
              active ? "bg-subtle font-medium text-foreground" : "text-muted hover:bg-subtle hover:text-foreground"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </>
  );
}
