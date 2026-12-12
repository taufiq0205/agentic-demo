import Link from "next/link";
import Icon from "@/components/Icon";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-subtle text-muted">
        <Icon name="search" className="size-6" />
      </div>
      <h1 className="text-xl font-semibold tracking-tight">Not found</h1>
      <p className="mt-1 text-sm text-muted">We could not find that page.</p>
      <Link href="/events" className="btn btn-secondary mt-6">
        Back to events
      </Link>
    </div>
  );
}
