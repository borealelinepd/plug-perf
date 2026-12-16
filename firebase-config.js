/* Shared pad (TEST BUILD) – the ONE place for the Firebase settings.

   To connect it to your Firebase project:
   1. Firebase console > Project settings (gear) > General > Your apps > the web app > "SDK setup and configuration" > Config.
   2. Copy just the part from {  to  } (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).
   3. Paste it below in place of  null  so the line reads:  window.FIREBASE = { apiKey: "...", ... };
   4. Save this file (Ctrl+S) and reload pad.html.
   While it says null, the page runs on the local stand-in (this browser only). */
window.FIREBASE = null;

/* TEST mode: sign-ins are the users you add in Firebase console > Authentication > Users > Add user.
   No email confirmation and no Airtable Employees list yet. An email with "manager" in it gets the view-only screen.
   Set to false once the Airtable allowed list is in (see tools/PAD-SETUP.md). */
window.PAD_TEST = true;

/* Only emails at this domain can sign in (checked once PAD_TEST is false). */
window.PAD_DOMAIN = 'bonnettsenergy.com';
