# Student Event Registration System

* **Author:** Muhammad Taufiq
* **Date:** 2026-12-12

## Overview

About 100 students currently find events on social media and sign up through Google Forms. With many events running, a student cannot tell which ones they already signed up for.

This web app gives students one place to browse events, register, and cancel. Each event card shows the remaining seats and a "registered" badge if the student is signed up. Organisers create and manage their own events and see who registered. Students sign in with a student email. An admin approves organisers. The interface is modern and works on phones.

Success measure: every event shows an accurate remaining-seat count.

## Analysis

Findings come from four Goldfish reviews (design, simplicity and cost, correctness and security, and a zoom-out with inventive transforms). Items marked **Decision needed** change the scope you agreed in chat.

### Findings that threaten the success measure

1. **Seat count can be wrong when two students register at the same time.** If the app checks the count and then inserts, both can take the last seat. Fix: compute remaining seats as capacity minus the number of active registrations (never a stored counter), and do register, cancel, and capacity edits inside one database transaction that locks the event row. Test with 20 parallel requests for 1 seat.
2. **"No duplicate registrations" must be a database rule, not a screen rule.** Add a unique constraint on (event, student). A second register call returns the existing registration. Decide whether re-registering after cancelling reuses the old row (recommended) or adds a new one.
3. **The capacity floor has the same race.** Lowering capacity must check the registered count in the same locked transaction, so capacity can never drop below it.

### Findings about permissions and identity

4. **Organiser-only is more than a role check.** An organiser could edit or view participants of another organiser's event by changing the event ID. Every update, delete, capacity change, and participant view must check that the event belongs to the signed-in organiser. Return "not found" on a mismatch. Participant lists contain student emails, so this is also a privacy risk.
5. **A typed email ending in the student domain proves nothing.** Anyone could sign in as another student. Require email verification (one-time link or code) and match the domain exactly. Lower-case and trim addresses.
6. **Organiser approval needs defined states.** Pending, approved, revoked. Only the admin can change them. The first admin is set in configuration, with no sign-up path. Decide what happens to a revoked organiser's live events (freeze them or cancel them). With about 100 students and a few organisers, the admin can change a flag in the database instead of using a built-in admin screen.

### Findings that question a decision made in chat

7. **View tracking plus "notify students who viewed when capacity is lowered" is the weakest feature.** Three reviewers raised it independently.
   * Lowering capacity means fewer seats. The message gives non-registered viewers nothing they can act on, so the trigger looks inverted. The useful moments are when seats are added or a seat opens up.
   * The tracker records which student opened which event. That is a behaviour log of identifiable people, with no stated retention, consent, or definition of "opened" (bots and page prefetch would count).
   * Alternative: a "Notify me" button on full events. Students opt in, no tracking is needed, and it covers both "seats added" and "a seat opened".
   * If the tracker stays: record one row per signed-in student per event (first view only), keep it hidden from organisers, delete it after the event ends, and show a one-line notice. Notify at most once per event per change.
   * **Resolved:** author chose "Notify me". The tracker and the "capacity lowered" notice are dropped.
8. **Deleting an event should be a soft delete.** A hard delete would remove the registrations needed to notify students and the reason students must see. Mark the event "cancelled" and keep it visible, with the reason, in the student's list. The double confirm is a screen feature only, so the server must also require the reason (limit about 500 characters, escaped when displayed). One confirm that states "N registered students will be notified" gives the same safety with less friction. Soft delete **resolved** by author. **Resolved:** author keeps the double confirm. The second confirm screen states how many registered students will be notified, and the server also requires the reason.

### Findings about the original problem ("students lose track")

9. **The decisions so far put a badge on the browse list but have no "My events" view.** Add a page listing the student's registrations sorted by date, with countdowns and a cancel button, and make it the page students land on after sign-in.
10. **Announcements stay on social media, so the app becomes a second place to check.** Give each event a public link that shows title, date, and seats left. Organisers paste it into their social posts. A downloadable calendar entry (.ics) per event keeps the date visible outside the app.
11. **Organisers will keep using Google Forms if they cannot see participants in a sheet.** The participant list needs a CSV export.

### Findings about time and notifications

12. **Event date needs a time of day and a timezone.** Store start time in UTC, show it in the campus timezone, and show the exact date and time first with the countdown second. The server decides whether cancel is still allowed (current time before start). Past start times are rejected when creating an event. A browser countdown cannot enforce the cutoff.
13. **Changing an event's date, time, or place after students registered needs a notification too**, not only cancellation.
14. **Notifications need a defined store.** One table with recipient, message, event link, a snapshot of the event title, and a read time. Write them in the same transaction as the change, so a crash cannot leave students unnotified. The bell shows an unread count and each item links to the event. Polling every 60 seconds is enough at this size. The same table can feed email later.
15. **Lifecycle states are undefined.** Suggested: published, full (derived from seats), cancelled, past. Past events move to a "history" list.

### Ideal Final Result

A student opens one link, signs in with a verified student email, and lands on "My events": registered events sorted by date with countdowns and a cancel button. Browsing shows cards with a "registered" badge, remaining seats, and a "Notify me" button when full. Every event has a public link that organisers share on social media. Organisers, approved by an admin, manage only their own events, see a participant list with CSV export, and cancel with a required reason. All notices go through one notification table shown in the bell. Registration is one atomic step, one seat per student per event.

### Smallest build (from the simplicity review)

Hosted authentication restricted to the student domain with email verification, one Postgres database (events, registrations, notifications, user role), database-level permission rules, and a free-tier host. About 100 users and a few events per week will not hit any limits, so a custom backend, queues, or caches are not needed.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Student sign-in with verified student email.
  * Browse events with remaining seats and a "registered" badge; full events listed as full and not registrable.
  * Register and cancel until the event starts; no duplicate registrations.
  * "My events" page for the student's registrations.
  * Organisers (admin-approved) create, update, and cancel only their own events, with date and time, capacity, and a required cancellation reason.
  * Capacity cannot be set below the registered count; raising it is allowed.
  * Organiser participant list (with CSV export).
  * "Notify me" button on full events. Opted-in students get a bell notification when a seat opens (a cancellation) or capacity is raised.
  * Bell-icon notifications: event cancelled, event changed, seat available.
  * Accurate seat count under simultaneous registrations.
  * Modern, responsive interface.
* **Out-of-Scope Non-Goals:**
  * Email or push notifications (bell only for now).
  * Waitlist queue with automatic promotion.
  * Admin screens for approving organisers (database flag for now).
  * Search and filter beyond a date-sorted list and a text box.
  * Payments, ticketing, QR check-in, attendance tracking.
  * Migrating old Google Form data.

## Alternatives Weighed

* **"Notify me" button on full events instead of view tracking:** Accepted by author. View tracking rejected: privacy cost and the trigger gave non-registered viewers nothing to act on. It removes a table and a privacy question.
* **Waitlist with automatic promotion:** Not chosen for now. Out of scope by the author's scope (bell-only, small app); "Notify me" covers the need more cheaply.
* **Hard delete of events:** Rejected on technical grounds. It destroys the registrations and reason needed to notify students.
* **Custom-built authentication and admin approval screens:** Not chosen. Hosted authentication and a database flag cover about 100 users.
* **Stored seat counter:** Rejected on technical grounds. It can drift from real registrations. Derive the count instead.
* **Email notifications:** Not chosen. Author scoped to bell icon for now; the notification table keeps this open.

## Key Decisions & Staging for Next Steps

Agreed in chat:
* Timezone: Asia/Kuala_Lumpur. Store start times in UTC, display in this timezone.
* Student email domain is always `student.com` (exact match after the last `@`, verified by one-time link or code).
* Revoked organiser: their upcoming events are frozen. They stay visible with registrations kept, and nobody can edit or cancel them until an admin restores the organiser or reassigns the events.
* In scope (confirmed by author): "My events" page, public shareable event link, CSV export of participants.
* Users: about 100 students; student email sign-in; organisers approved by admin.
* Full event: students cannot register; event shows as full.
* Time: organiser sets event date and a countdown is shown; students register or cancel until the event starts.
* Organisers create, update, and delete (cancel) only their own events. Cancellation needs a double confirm and a reason; registered students get a notification.
* Lowering capacity below the registered count is blocked; raising it is allowed.
* Events show a remaining-seats count; students see a "registered" badge on the card.
* Notifications go to the bell icon only.
* View tracker dropped. Replaced by an opt-in "Notify me" button on full events (decided in review).
* Seat count is derived from registrations (capacity minus active registrations, no stored counter). Register, cancel, and capacity edits run in one transaction that locks the event row. A unique constraint on (event, student) prevents duplicates (decided in review).
* Cancelling an event marks it "cancelled" and keeps it, with the reason, visible to registered students. No hard delete (decided in review).
* Success: every event shows an accurate seat count.

Open questions for the author: none.
