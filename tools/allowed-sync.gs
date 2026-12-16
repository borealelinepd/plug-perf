/* Boreal Notes shared pad – copy the allowed list from Airtable Employees into Firestore (config/allowed), hourly.
   Writes only when the list changed, so it costs almost nothing against the Firestore free limits.

   Setup (script.google.com, signed in as a Google account that is an Owner/Editor of the Firebase project):
   1. New project, paste this file. In Project Settings tick "Show appsscript.json" and set its oauthScopes to
      ["https://www.googleapis.com/auth/datastore","https://www.googleapis.com/auth/script.external_request",
       "https://www.googleapis.com/auth/script.scriptapp"]
   2. Project Settings > Script properties: AIRTABLE_TOKEN (personal access token, scope data.records:read on the
      Timesheets base), AIRTABLE_BASE (appiiLVuqWgtd2l6E = Timesheets), FIREBASE_PROJECT (the Firebase project id).
   3. Check the field names below match the Employees table, run syncAllowed once (approve access), then run
      installHourly once. */
const TABLE = 'Employees';
const EMAIL_FIELD = 'Email';
const ROLE_FIELD = 'Position';              // anything with "Manager" in it = view-only
const ACCESS_FIELD = 'Boreal Notes access'; // only ticked people get in
const ACTIVE_FIELD = 'Active';              // unticked Active = no access (people only; Position "Unit" rows skip this so units stay off the timesheets)
const DOMAIN = '';                          // '' = any email domain

function syncAllowed() {
  const p = PropertiesService.getScriptProperties();
  const token = p.getProperty('AIRTABLE_TOKEN'), base = p.getProperty('AIRTABLE_BASE'), project = p.getProperty('FIREBASE_PROJECT');
  const emails = {};
  let offset = '';
  do {
    const url = 'https://api.airtable.com/v0/' + base + '/' + encodeURIComponent(TABLE) + '?pageSize=100' +
      '&fields[]=' + encodeURIComponent(EMAIL_FIELD) + '&fields[]=' + encodeURIComponent(ROLE_FIELD) +
      '&fields[]=' + encodeURIComponent(ACCESS_FIELD) +
      (ACTIVE_FIELD ? '&fields[]=' + encodeURIComponent(ACTIVE_FIELD) : '') + (offset ? '&offset=' + offset : '');
    const r = JSON.parse(UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + token } }).getContentText());
    for (const rec of r.records) {
      const f = rec.fields, e = String(f[EMAIL_FIELD] || '').trim().toLowerCase();
      if (!e.includes('@') || (DOMAIN && !e.endsWith(DOMAIN))) continue;
      if (!f[ACCESS_FIELD]) continue;
      const isUnit = /^unit$/i.test(String(f[ROLE_FIELD] || '').trim());
      if (ACTIVE_FIELD && !f[ACTIVE_FIELD] && !isUnit) continue;
      const role = (Array.isArray(f[ROLE_FIELD]) ? f[ROLE_FIELD].join(', ') : String(f[ROLE_FIELD] || '')).trim() || 'Crew';
      emails[e] = role;
    }
    offset = r.offset || '';
  } while (offset);

  const json = JSON.stringify(Object.keys(emails).sort().map(k => [k, emails[k]]));
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, json));
  if (p.getProperty('LAST_HASH') === hash) return 'unchanged';

  const fields = {};
  for (const e in emails) fields[e] = { stringValue: emails[e] };
  const doc = { fields: { emails: { mapValue: { fields: fields } }, updated: { timestampValue: new Date().toISOString() } } };
  UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/config/allowed', {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify(doc),
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  p.setProperty('LAST_HASH', hash);
  Logger.log('written ' + Object.keys(emails).length);
}

function installHourly() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncAllowed').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncAllowed').timeBased().everyHours(1).create();
}
