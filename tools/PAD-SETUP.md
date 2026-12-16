# Shared pad (TEST BUILD) – going from the local stand-in to Firebase

## Test mode (now)
`firebase-config.js` has `window.PAD_TEST = true`: sign-ins are users added by hand in Firebase console > Authentication > Users,
with no email confirmation and no Airtable list; an email with "manager" in it gets the view-only screen.
Use `firestore.test.rules` (any signed-in user reads/writes pads). Before crews use it: set PAD_TEST to false,
publish `firestore.rules`, and set up the Airtable sync below.

## For real

Until this is done, `pad.html` runs on a local stand-in: everything stays in one browser, and two tabs act as two units.

1. **Firebase project** (console.firebase.google.com), Spark (free) plan.
   - Build > Authentication > Sign-in method: turn on **Email/Password**.
   - Build > Firestore Database: create it (production mode, a Canada region).
   - Firestore > Rules: paste `firestore.rules` from this repo and Publish.
   - Authentication > Settings > Authorized domains: add `borealelinepd.github.io`.
2. **Web app config**: Project settings > Your apps > Add app (Web). Copy the `firebaseConfig` object into
   `firebase-config.js` in place of `null`. That file is the only place it goes.
3. **Allowed list**: set up `tools/allowed-sync.gs` in Apps Script (steps at the top of the file). It copies
   Airtable Employees into `config/allowed` every hour, and only writes when something changed.
4. Each person: open the page, **Create account** with their company email, click the link in the email, sign in.

## Free limits (Spark: 50,000 reads / 20,000 writes / 1 GiB a day)
- One document per pad. Typed times are batched: at most one write every 20 s per unit while typing.
- Units listen to their pad (one read per change each); managers poll every 2 min, only while the screen is open.
- The rules read `config/allowed` on each request (one extra read per write).
- Estimate for 14 units on 7 pads, 24 h: about 6,000 writes and 20,000 reads a day.
