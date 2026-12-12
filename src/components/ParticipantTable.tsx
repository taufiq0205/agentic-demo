import { formatKl } from "@/lib/time";

type Participant = { display_name: string; email: string; registered_at: string };

export default function ParticipantTable({ rows }: { rows: Participant[] }) {
  if (rows.length === 0) return <p className="p-6 text-center text-sm text-muted">No registrations yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-subtle text-xs font-medium tracking-wide text-muted uppercase">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">
              Name
            </th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">
              Registered
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const [date, time] = formatKl(r.registered_at).split(", ");
            return (
              <tr key={r.email}>
                {/* max-w-0 makes the email wrap instead of widening the table. */}
                <td className="w-full max-w-0 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      {r.display_name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.display_name}</p>
                      <p className="text-xs break-all text-muted">{r.email}</p>
                    </div>
                  </div>
                </td>
                {/* Date and time stack on phones so the email keeps its width. */}
                <td className="px-4 py-3 text-right whitespace-nowrap text-muted tabular-nums">
                  <time dateTime={r.registered_at}>
                    {date}
                    <span className="hidden sm:inline">, </span>
                    <br className="sm:hidden" />
                    {time}
                  </time>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
