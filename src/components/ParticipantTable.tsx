import { formatKl } from "@/lib/time";

type Participant = { display_name: string; email: string; registered_at: string };

export default function ParticipantTable({ rows }: { rows: Participant[] }) {
  if (rows.length === 0) return <p>No registrations yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="p-2">Name</th>
            <th className="p-2">Email</th>
            <th className="p-2">Registered</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.email} className="border-b">
              <td className="p-2">{r.display_name}</td>
              <td className="p-2">{r.email}</td>
              <td className="p-2">{formatKl(r.registered_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
