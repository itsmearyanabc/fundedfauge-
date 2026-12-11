// Tiny Firestore REST client for the public homepage (no SDK, keeps the page light).
// Reads public content and writes only what the security rules allow anonymous visitors to write.
(function () {
 // Unreplaced build placeholders (%VITE_...%) count as empty.
 const meta = name => { const v = document.querySelector(`meta[name="${name}"]`)?.content || ''; return v.includes('%') ? '' : v; };
 const project = meta('ff-project');
 const key = meta('ff-key');
 const emulator = meta('ff-firestore-emulator');
 const root = `projects/${project}/databases/(default)/documents`;
 const origin = emulator ? `http://${emulator}/v1/` : 'https://firestore.googleapis.com/v1/';
 const withKey = url => key && !emulator ? url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key) : url;

 const decode = value => {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return fields(value.mapValue.fields);
  return null;
 };
 const fields = map => Object.fromEntries(Object.entries(map || {}).map(([name, value]) => [name, decode(value)]));
 const encode = value => {
  if (value === null || value === undefined) return {nullValue: null};
  if (value instanceof Date) return {timestampValue: value.toISOString()};
  if (typeof value === 'boolean') return {booleanValue: value};
  if (typeof value === 'number') return Number.isInteger(value) ? {integerValue: String(value)} : {doubleValue: value};
  if (Array.isArray(value)) return {arrayValue: {values: value.map(encode)}};
  if (typeof value === 'object') return {mapValue: {fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]))}};
  return {stringValue: String(value)};
 };
 const asDoc = doc => ({id: doc.name.split('/').pop(), ...fields(doc.fields)});

 async function get(path) {
  const response = await fetch(withKey(origin + root + '/' + path));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Firestore ' + response.status);
  return asDoc(await response.json());
 }
 async function list(collection) {
  const response = await fetch(withKey(origin + root + '/' + collection + '?pageSize=50'));
  if (!response.ok) throw new Error('Firestore ' + response.status);
  return ((await response.json()).documents || []).map(asDoc);
 }
 async function commit(writes) {
  const response = await fetch(withKey(origin + `projects/${project}/databases/(default)/documents:commit`), {
   method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({writes})
  });
  if (!response.ok) throw new Error('Could not save. Please try again.');
 }
 const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);

 // Giveaway week: Monday 00:00 to Sunday 23:59 IST. 325800000 ms = Mon 5 Jan 1970 00:00 IST.
 const WEEK = 604800000, WEEK_OFFSET = 325800000;
 const weekStart = (now = Date.now()) => Math.floor((now - WEEK_OFFSET) / WEEK) * WEEK + WEEK_OFFSET;
 const sha256 = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('');
 const created = [{fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'}];
 async function commitRaw(writes) {
  const response = await fetch(withKey(origin + `projects/${project}/databases/(default)/documents:commit`), {
   method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({writes})
  });
  if (response.ok) return {ok: true};
  let status = '';
  try { status = (await response.json()).error?.status || ''; } catch {}
  return {ok: false, status, code: response.status};
 }

 window.FF = {
  weekStart,
  doc: path => get(path),
  // One entry per email and one per WhatsApp number per week. Doc IDs are hashes, so a repeat entry
  // collides with the existing document and the whole write is refused (rules + exists:false precondition).
  enterGiveaway: async ({name, email, whatsapp, country, popupId, source}) => {
   const start = weekStart();
   const mail = email.trim().toLowerCase();
   const [mailHash, phoneHash] = await Promise.all([sha256(mail), sha256(whatsapp)]);
   const at = new Date(start);
   const entry = {name, email: mail, whatsapp, country, consent: true, weekStart: at, source: source || 'popup', popupId: popupId || ''};
   const result = await commitRaw([
    {update: {name: `${root}/giveawayEntries/${start}_${mailHash}`, fields: encode(entry).mapValue.fields}, currentDocument: {exists: false}, updateTransforms: created},
    {update: {name: `${root}/giveawayPhones/${start}_${phoneHash}`, fields: encode({weekStart: at}).mapValue.fields}, currentDocument: {exists: false}, updateTransforms: created}
   ]);
   if (!result.ok) {
    if (['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'PERMISSION_DENIED'].includes(result.status)) return {duplicate: true};
    throw new Error('Could not save your entry. Check your connection and try again.');
   }
   // Member record (first time only); a returning member already has one, so a failure here is expected.
   await commitRaw([{update: {name: `${root}/members/${mailHash}`, fields: encode({name, email: mail, whatsapp, country, consent: true, source: source || 'popup'}).mapValue.fields}, currentDocument: {exists: false}, updateTransforms: created}]).catch(() => {});
   return {ok: true};
  },
  ready: Boolean(project),
  catalog: () => get('config/catalog').then(doc => (doc && Array.isArray(doc.firms) ? doc.firms : null)),
  popups: () => list('popups'),
  payouts: () => get('publicPayouts/latest').then(doc => doc?.snapshot || null),
  // Set by the trader app after Google sign-in, so the homepage can say "Dashboard" without loading the SDK.
  member: () => { try { return localStorage.getItem('ff-member') === '1'; } catch { return false; } },
  lead: ({name, email, popupId}) => commit([{
   update: {name: `${root}/leads/${randomId()}`, fields: {name: encode(name), email: encode(email), consent: encode(true), popupId: encode(popupId || '')}},
   currentDocument: {exists: false},
   updateTransforms: [{fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'}]
  }]),
  bump: (popupId, counter) => commit([{
   transform: {document: `${root}/popupStats/${popupId}`, fieldTransforms: [{fieldPath: counter, increment: {integerValue: '1'}}]}
  }]).catch(() => {}),
  // Anonymous per-firm counters (copies / clicks / views). Views count once per firm per visit.
  firmBump: (firmId, counter) => {
   if (!/^[a-z0-9-]{1,60}$/.test(firmId || '')) return Promise.resolve();
   if (counter === 'views') { try { const k = 'ff-v-' + firmId; if (sessionStorage.getItem(k)) return Promise.resolve(); sessionStorage.setItem(k, '1'); } catch {} }
   return commit([{transform: {document: `${root}/firmStats/${firmId}`, fieldTransforms: [{fieldPath: counter, increment: {integerValue: '1'}}]}}]).catch(() => {});
  }
 };
 // First-touch source ("how did you find us"), saved to the member's profile when they sign up.
 try {
  if (!localStorage.getItem('ff-src')) {
   const q = new URLSearchParams(location.search), ref = document.referrer;
   const external = ref && !ref.startsWith(location.origin);
   const src = {utm_source: (q.get('utm_source') || '').slice(0, 100), utm_medium: (q.get('utm_medium') || '').slice(0, 100), utm_campaign: (q.get('utm_campaign') || '').slice(0, 100),
    referrer: external ? ref.split('?')[0].slice(0, 300) : '', landing: location.pathname.slice(0, 300), at: new Date().toISOString()};
   localStorage.setItem('ff-src', JSON.stringify(src));
  }
 } catch {}
})();
