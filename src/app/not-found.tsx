import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p>We could not find that page.</p>
      <Link href="/events" className="underline">
        Back to events
      </Link>
    </div>
  );
}
