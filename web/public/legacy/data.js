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

 window.FF = {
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
  }]).catch(() => {})
 };
})();
