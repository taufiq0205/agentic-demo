import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const env = Object.fromEntries(
  execSync("npx supabase status -o env", { encoding: "utf8" })
    .split("\n")
    .map((l) => l.match(/^(\w+)="(.*)"$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [m[1], m[2]]),
);
const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = env;

const run = randomUUID().slice(0, 8);
const password = `pw-${randomUUID()}`;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API_URL, SERVICE_ROLE_KEY, opts);

const userIds: string[] = [];
const eventIds: string[] = [];

async function createUser(email: string): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  userIds.push(data.user.id);
  return data.user.id;
}

async function createStudents(n: number, tag: string) {
  const ids = await Promise.all(
    Array.from({ length: n }, (_, i) => createUser(`s${i}-${tag}-${run}@student.com`)),
  );
  return Promise.all(
    ids.map(async (id, i) => {
      const client = createClient(API_URL, ANON_KEY, opts);
      const { error } = await client.auth.signInWithPassword({
        email: `s${i}-${tag}-${run}@student.com`,
        password,
      });
      if (error) throw error;
      return { id, client };
    }),
  );
}

async function createEvent(organiserId: string, capacity: number): Promise<string> {
  const { data, error } = await admin
    .from("events")
    .insert({
      organiser_id: organiserId,
      title: `Concurrency ${run}`,
      location: "Hall",
      starts_at: new Date(Date.now() + 7 * 864e5).toISOString(),
      capacity,
    })
    .select("id")
    .single();
  if (error) throw error;
  eventIds.push(data.id);
  return data.id;
}

let organiserId: string;
let organiser: SupabaseClient;

beforeAll(async () => {
  organiserId = await createUser(`org-${run}@student.com`);
  const { error } = await admin
    .from("profiles")
    .update({ organiser_status: "approved" })
    .eq("id", organiserId);
  if (error) throw error;
  organiser = createClient(API_URL, ANON_KEY, opts);
  const signIn = await organiser.auth.signInWithPassword({
    email: `org-${run}@student.com`,
    password,
  });
  if (signIn.error) throw signIn.error;
});

afterAll(async () => {
  if (eventIds.length) {
    await admin.from("registrations").delete().in("event_id", eventIds);
    await admin.from("notify_requests").delete().in("event_id", eventIds);
    await admin.from("notifications").delete().in("event_id", eventIds);
    await admin.from("events").delete().in("id", eventIds);
  }
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
});

describe("concurrency", () => {
  it("20 students racing for the last seat: one wins, seats_left is 0", async () => {
    const eventId = await createEvent(organiserId, 1);
    const students = await createStudents(20, "race");

    const results = await Promise.all(
      students.map((s) => s.client.rpc("register_for_event", { p_event_id: eventId })),
    );
    const failures = results.filter((r) => r.error);
    expect(failures).toHaveLength(19);
    for (const f of failures) expect(f.error?.message).toBe("event_full");

    const { data: regs } = await admin
      .from("registrations")
      .select("id")
      .eq("event_id", eventId)
      .eq("status", "registered");
    expect(regs).toHaveLength(1);

    const { data: view } = await students[0].client
      .from("events_with_seats")
      .select("seats_left, registered_count")
      .eq("id", eventId)
      .single();
    expect(view).toEqual({ seats_left: 0, registered_count: 1 });
  });

  it("one student pressing Register 10 times creates one row", async () => {
    const eventId = await createEvent(organiserId, 5);
    const [student] = await createStudents(1, "dup");

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        student.client.rpc("register_for_event", { p_event_id: eventId }),
      ),
    );
    expect(results.filter((r) => r.error)).toHaveLength(0);

    const { data } = await admin.from("registrations").select("id").eq("event_id", eventId);
    expect(data).toHaveLength(1);
  });

  it("two concurrent location edits leave one unread event_changed per student", async () => {
    const eventId = await createEvent(organiserId, 5);
    const students = await createStudents(3, "edit");
    for (const s of students) {
      const { error } = await s.client.rpc("register_for_event", { p_event_id: eventId });
      expect(error).toBeNull();
    }
    const { data: ev } = await admin
      .from("events")
      .select("title, description, starts_at")
      .eq("id", eventId)
      .single();

    const edit = (location: string) =>
      organiser.rpc("update_event", {
        p_event_id: eventId,
        p_title: ev!.title,
        p_description: ev!.description,
        p_location: location,
        p_starts_at: ev!.starts_at,
        p_capacity: 5,
      });
    const results = await Promise.all([edit("Room A"), edit("Room B")]);
    expect(results.map((r) => r.error)).toEqual([null, null]);

    const { data: notes } = await admin
      .from("notifications")
      .select("user_id")
      .eq("event_id", eventId)
      .eq("type", "event_changed")
      .is("read_at", null);
    expect(notes).toHaveLength(3);
    expect(new Set(notes!.map((n) => n.user_id)).size).toBe(3);
  });
});
