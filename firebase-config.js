/* Shared pad (TEST BUILD) – the ONE place to put the Firebase settings.
   While FIREBASE is null the app runs on a local stand-in: everything is kept in this browser,
   and two tabs/windows of the same browser act as two units on the same pad.
   To go to Firebase: Firebase console > Project settings > Your apps > Web app > "SDK setup and
   configuration" > Config, and paste the object here in place of null, e.g.
   window.FIREBASE = { apiKey:"…", authDomain:"…", projectId:"…", appId:"…" };
   Then publish firestore.rules (see tools/PAD-SETUP.md). */
window.FIREBASE = null;

/* Only emails at this domain can sign in. */
window.PAD_DOMAIN = 'bonnettsenergy.com';
