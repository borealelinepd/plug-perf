# Boreal Notes preview (stage notes + shared pad) – setup

The live app looks the same to everyone. The new pages only show on a computer where the preview switch is on.

## Preview switch (per browser)
- Turn on: open `https://borealelinepd.github.io/plug-perf/?preview=on` once. Links to **Stage notes** and **Shared pad** appear under the version line.
- Turn off: open `https://borealelinepd.github.io/plug-perf/?preview=off`.
- Anyone else opening `stages.html` or `pad.html` gets "Not available".

## Firebase (production)
1. Firestore Database > **Rules**: replace everything with `firestore.rules` from this repo, **Publish**.
2. Authentication > Sign-in method: **Email/Password** on. Authentication > Settings > Authorized domains: `borealelinepd.github.io` listed.
3. Open the Shared pad, paste the web app config into **Connect to Firebase** (Project settings > General > Your apps > Config, from `{` to `}`). Kept in that browser only, once per computer.

## Who can sign in (Airtable Employees, Timesheets base)
- Tick **Boreal Notes access**, fill **Email**, keep **Active** ticked.
- **Position** containing "Manager" = view-only.
- `tools/allowed-sync.gs` (Google Apps Script) copies the list to Firestore `config/allowed` every hour, only when it changed. Setup steps are at the top of that file.
- Each person: Shared pad > **Create account** with that same email, click the link in the confirmation email, sign in.

## Free limits (Spark: 50,000 reads / 20,000 writes a day)
One document per pad; typed times batched (≤1 write / 20 s per unit); managers poll every 2 min. About 6,000 writes and 20,000 reads a day for 14 units on 7 pads.
