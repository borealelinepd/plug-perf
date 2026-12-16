/* Shared pad – Firebase settings.
   The settings are NOT kept in this public repo: paste them once on the pad's sign-in screen
   ("Connect to Firebase") and they are kept in that browser only. Each computer that uses the pad does this once.
   (Firebase console > Project settings (gear) > General > Your apps > the web app > Config: copy from { to }.) */
window.FIREBASE = null;
try { const c = JSON.parse(localStorage.getItem('bn.firebase') || 'null'); if (c && c.apiKey && c.projectId) window.FIREBASE = c; } catch (e) {}

/* Real sign-ins: each person creates an account with their email, confirms it from the email link, and must be
   ticked "Boreal Notes access" in Airtable Employees (copied to Firebase every hour by tools/allowed-sync.gs).
   Position containing "Manager" = view-only screen. */
window.PAD_TEST = false;

/* Leave '' to allow any email that is on the Airtable list (the list is the gate). */
window.PAD_DOMAIN = '';
