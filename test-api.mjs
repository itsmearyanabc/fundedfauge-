import fs from 'node:fs';import assert from 'node:assert/strict';
import {riseSnapshot} from './worker/rise-chain.mjs';
const cutoff = Date.parse('2026-12-06T10:00:00Z') / 1000;
const newest = {at:cutoff-100,amount:125000000};
const bucket = {count:1,total:newest.amount,largest:newest.amount,latest:newest};
const older = {count:1,total:200000000,largest:200000000,latest:{at:cutoff-172800,amount:200000000}};
const riseFirm = {all:{count:2,total:325000000,largest:200000000,latest:newest},buckets:[[cutoff-172800,older],[cutoff-900,bucket]]};
const riseWindows = riseSnapshot({asOf:cutoff,firms:{'tradeify-futures':riseFirm,fundednext:riseFirm}}).windows;
assert.equal(riseWindows['24h'][0].largest,125);
assert.equal(riseWindows['7d'][0].largest,200);
assert.equal(riseWindows['30d'][0].latest.amount,125);
assert.equal(riseWindows.all[0].count,2);
const source=fs.readFileSync('worker/api.js','utf8');const {default:app}=await import('data:text/javascript;base64,'+Buffer.from('const assets={"/admin/index.html":{data:"RWRpdG9yaWFsIGRlc2s="}};'+source).toString('base64'));
const payoutSource=fs.readFileSync('worker/payout-feed.js','utf8');
const {normalizePayoutFeed}=await import('data:text/javascript;base64,'+Buffer.from(payoutSource+'\nexport {normalizePayoutFeed};').toString('base64'));
const now = Date.parse('2026-12-06T10:00:00Z');
const payout = {id:'example',name:'Example',markets:['crypto'],onChainProgram:true,total:150,count:2,largest:90,latest:{at:'2026-12-06T09:00:00Z',amount:60}};
const feed = {asOf:new Date(now).toISOString(),windows:{'24h':[payout],'7d':[payout],'30d':[payout],all:[payout]}};
assert.deepEqual(normalizePayoutFeed(feed,now).windows['24h'][0].latest,{at:'2026-12-06T09:00:00.000Z',amount:60});
assert.throws(()=>normalizePayoutFeed({...feed,windows:{...feed.windows,'7d':null}},now),/Invalid payout window/);
assert.throws(()=>normalizePayoutFeed({...feed,windows:{...feed.windows,'24h':[{...payout,latest:{...payout.latest,at:'2026-12-04T09:00:00Z'}}]}},now),/Invalid payout row/);
const origin = 'https://test.example';
const credentials = {ADMIN_USER:'admin', ADMIN_PASSWORD:'a'.repeat(32)};
const sessions = new Map();
function withSessions(db) {
 return {prepare(sql) {
  return {bind(...args) {
   if (sql.includes("id GLOB 'session-*'")) return {run: async()=>{}};
   if (!String(args[0]).startsWith('session-')) return db.prepare(sql).bind(...args);
   return {
    first: async () => sessions.get(args[0]),
    run: async () => sql.startsWith('DELETE')
     ? sessions.delete(args[0])
     : sessions.set(args[0],{updated_at:args[2]})
   };
  }};
 }};
}
const signIn = (env, password = credentials.ADMIN_PASSWORD, sourceOrigin = origin) =>
 app.fetch(new Request(origin+'/admin/login',{
  method:'POST', headers:{Origin:sourceOrigin},
  body:new URLSearchParams({id:credentials.ADMIN_USER,password})
 }),env);
const loginEnv = {...credentials, DB:withSessions(), ADMIN_LOGIN_LIMIT:{limit:async()=>({success:true})}};
const page = await app.fetch(new Request(origin+'/admin'),loginEnv);
assert.equal(page.status,200);
assert.equal(page.headers.has('WWW-Authenticate'),false);
assert.equal(page.headers.get('Referrer-Policy'),'same-origin');
assert.match(await page.text(), /Admin ID/);
assert.equal((await signIn(loginEnv,'incorrect')).status,401);
assert.equal((await signIn(loginEnv,undefined,'https://other.example')).status,403);
assert.equal((await signIn({...loginEnv,ADMIN_LOGIN_LIMIT:undefined})).status,503);
const blocked = await signIn({...loginEnv,ADMIN_LOGIN_LIMIT:{limit:async()=>({success:false})}});
assert.equal(blocked.status,429);
assert.equal(blocked.headers.get('Retry-After'),'60');
const signedIn = await signIn(loginEnv);
assert.equal(signedIn.status,303);
const cookieHeader = signedIn.headers.get('Set-Cookie');
assert.match(cookieHeader,/Secure; HttpOnly; SameSite=Strict/);
const cookie = cookieHeader.split(';')[0];
const turnstileEnv = {...loginEnv, TURNSTILE_SITE_KEY:'example-site', TURNSTILE_SECRET:'example-secret'};
const widget = await app.fetch(new Request(origin+'/admin'),turnstileEnv);
assert.match(await widget.text(), /data-action="admin-login"/);
assert.equal((await signIn(turnstileEnv)).status,400);
assert.equal((await signIn({...turnstileEnv,TURNSTILE_SECRET:undefined})).status,503);
const verifyLogin = () => app.fetch(new Request(origin+'/admin/login',{
 method:'POST', headers:{Origin:origin},
 body:new URLSearchParams({id:credentials.ADMIN_USER,password:credentials.ADMIN_PASSWORD,'cf-turnstile-response':'test-token'})
}),turnstileEnv);
const originalFetch = globalThis.fetch;
try {
 globalThis.fetch = async () => Response.json({success:true,action:'admin-login',hostname:'other.example'});
 assert.equal((await verifyLogin()).status,400);
 globalThis.fetch = async () => Response.json({success:true,action:'admin-login',hostname:'test.example'});
 assert.equal((await verifyLogin()).status,303);
} finally {
 globalThis.fetch = originalFetch;
}
const adminPage = (value, env=loginEnv) => app.fetch(new Request(origin+'/admin',{headers:{Cookie:value}}),env);
assert.match(await (await adminPage(cookie)).text(), /Editorial desk/);
assert.match(await (await adminPage(cookie+'a')).text(), /Admin ID/);
assert.match(await (await adminPage(cookie,{...loginEnv,ADMIN_PASSWORD:'b'.repeat(32)})).text(), /Admin ID/);
const logoutSession = (await signIn(loginEnv)).headers.get('Set-Cookie').split(';')[0];
const logout = await app.fetch(new Request(origin+'/admin/logout',{method:'POST',headers:{Cookie:logoutSession,Origin:origin}}),loginEnv);
assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
assert.match(await (await adminPage(logoutSession)).text(), /Admin ID/);
console.log('PASS: visible sign-in form, invalid credentials, origin check, rate limit, session protection and sign-out');
let saved;const DB={prepare(){return {bind(...values){return {first:async()=>saved?{payload:saved}:null,run:async()=>{saved=values[1]}}}}}};
const item={id:'test',name:'Test firm',description:'Testing',order:1,url:'https://example.com',featured:false};
const call=(method,data,authorized=true,sourceOrigin=origin)=>app.fetch(new Request(origin+'/api/catalog',{method,headers:{'content-type':'application/json',...(authorized?{Cookie:cookie}:{}),Origin:sourceOrigin},...(data?{body:JSON.stringify(data)}:{})}),{...credentials,DB:withSessions(DB)});
assert.equal((await call('PUT',[item],false)).status,403);assert.equal((await call('PUT',[item],true,'https://evil.example')).status,403);assert.equal((await call('PUT',[{...item,url:'javascript:alert(1)'}])).status,400);assert.equal((await call('PUT',[item])).status,200);assert.deepEqual(await (await call('GET')).json(),[item]);assert.equal((await call('PUT',[{...item,order:-1}])).status,400);assert.equal((await call('PUT',[])).status,200);assert.deepEqual(await (await call('GET')).json(),[]);console.log('PASS: authorization, origin checks, URL validation, save/read/delete, ranking validation');
assert.match(await (await app.fetch(new Request(origin+'/admin'),{DB})).text(), /Admin ID/);
assert.equal((await app.fetch(new Request('https://test.example/api/popup',{method:'PUT',headers:{Origin:'https://test.example','Content-Type':'application/json'},body:JSON.stringify({enabled:true})}),{DB})).status,401);
assert.equal((await app.fetch(new Request('https://test.example/api/leads'),{DB})).status,401);
assert.equal((await app.fetch(new Request('https://test.example/api/leads',{method:'POST',headers:{Origin:'https://test.example','Content-Type':'application/json'},body:JSON.stringify({name:'Test',email:'test@example.com',consent:false})}),{DB})).status,400);
console.log('PASS: unconfigured admin fails closed, protected popup/lead routes, required lead consent');
const records=new Map();
const popupDB={prepare(sql){return{bind(...values){return{
 first:async()=>records.has(values[0])?{payload:records.get(values[0]).payload}:null,
 run:async()=>{if(!sql.includes('DO NOTHING')||!records.has(values[0]))records.set(values[0],{payload:values[1],updated_at:values[2]});return{success:true}},
 all:async()=>({results:[...records.entries()].filter(([key])=>key.startsWith('lead-')).map(([,v])=>v)})
}}}}};
const popupEnv={...credentials,DB:withSessions(popupDB)};
const request=(path,method='GET',data,auth=false)=>app.fetch(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Cookie:cookie}:{})},...(data?{body:JSON.stringify(data)}:{})}),popupEnv);
const popup={enabled:true,type:'signup',title:'Join the Fauj',message:'Get updates'};
assert.equal((await request('/api/popup','PUT',popup,true)).status,200);
assert.equal((await (await request('/api/popup')).json()).title,popup.title);
assert.equal((await request('/api/popup','PUT',{...popup,type:'community',url:'javascript:alert(1)'},true)).status,400);
const lead={name:'Test visitor',email:'qa@example.com',consent:true,website:''};
assert.equal((await request('/api/leads','POST',lead)).status,200);
assert.equal((await request('/api/leads','POST',lead)).status,200);
const leads=await (await request('/api/leads','GET',undefined,true)).json();assert.equal(leads.length,1);assert.equal(JSON.parse(leads[0].payload).email,lead.email);
assert.equal((await request('/api/leads','POST',{...lead,website:'spam'})).status,400);
assert.deepEqual(await (await request('/api/me','GET',undefined,true)).json(),{admin:true});
console.log('PASS: popup persistence, unsafe community URL rejected, lead storage and deduplication, honeypot, authenticated identity');
const raw=(path,method,body,auth=true)=>app.fetch(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Cookie:cookie}:{})},body}),popupEnv);
assert.equal((await raw('/api/catalog','PUT','{not json')).status,400);
assert.equal((await raw('/api/catalog','PUT',JSON.stringify([{...item,url:'not a url'}]))).status,400);
assert.equal((await raw('/api/catalog','PUT',JSON.stringify([{...item,url:{}}]))).status,400);
assert.equal((await raw('/api/catalog','PUT',JSON.stringify([{...item,expires:'next week'}]))).status,400);
assert.match((await (await raw('/api/catalog','PUT',JSON.stringify([{...item,order:0}]))).json()).error,/Test firm: editorial rank/);
assert.equal((await raw('/api/catalog','PUT',JSON.stringify([{...item,expires:'2026-12-31',injected:'<script>'}]))).status,200);
assert.deepEqual(JSON.parse(records.get('main').payload),[{...item,expires:'2026-12-31'}]);
assert.equal((await raw('/api/popup','PUT',JSON.stringify({...popup,type:'community',url:'::::'}))).status,400);
assert.equal((await raw('/api/popup','PUT','null')).status,400);
assert.equal((await request('/api/popup','PUT',{...popup,enabled:false},true)).status,200);
assert.equal((await request('/api/leads','POST',{...lead,email:'other@example.com'})).status,403);
assert.equal((await app.fetch(new Request(origin+'/api/unknown'),popupEnv)).status,404);
assert.equal((await app.fetch(new Request(origin+'/missing.js'),popupEnv)).status,404);
console.log('PASS: malformed input returns 400, catalog fields whitelisted, expiry format, signups closed when pop-up is off, API 404');
assert.match(await (await app.fetch(new Request(origin+'/admin/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({id:'u',password:'p'})}),{...loginEnv,ADMIN_USER:'u',ADMIN_PASSWORD:'a'.repeat(11)})).text(),/not been configured/);
assert.equal((await app.fetch(new Request(origin+'/admin/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({id:'u',password:'a'.repeat(12)})}),{...loginEnv,ADMIN_USER:'u',ADMIN_PASSWORD:'a'.repeat(12)})).status,303);
console.log('PASS: admin password minimum is 12 characters');
