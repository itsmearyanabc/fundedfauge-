import fs from 'node:fs';import assert from 'node:assert/strict';
const source=fs.readFileSync('worker/api.js','utf8');const {default:app}=await import('data:text/javascript;base64,'+Buffer.from('const assets={};'+source).toString('base64'));
let saved;const DB={prepare(){return {bind(...values){return {first:async()=>saved?{payload:saved}:null,run:async()=>{saved=values[1]}}}}}};
const item={id:'test',name:'Test firm',description:'Testing',order:1,url:'https://example.com',featured:false};
const call=(method,data,authorized=true,origin='https://test.example')=>app.fetch(new Request('https://test.example/api/catalog',{method,headers:{'content-type':'application/json',...(authorized?{'Authorization':'Basic '+btoa('admin:'+ 'a'.repeat(32))}:{}),Origin:origin},...(data?{body:JSON.stringify(data)}:{})}),{DB,ADMIN_USER:'admin',ADMIN_PASSWORD:'a'.repeat(32)});
assert.equal((await call('PUT',[item],false)).status,403);assert.equal((await call('PUT',[item],true,'https://evil.example')).status,403);assert.equal((await call('PUT',[{...item,url:'javascript:alert(1)'}])).status,400);assert.equal((await call('PUT',[item])).status,200);assert.deepEqual(await (await call('GET')).json(),[item]);assert.equal((await call('PUT',[{...item,order:-1}])).status,400);assert.equal((await call('PUT',[])).status,200);assert.deepEqual(await (await call('GET')).json(),[]);console.log('PASS: authorization, origin checks, URL validation, save/read/delete, ranking validation');
assert.equal((await app.fetch(new Request('https://test.example/admin'),{DB})).status,401);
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
const popupEnv={DB:popupDB,ADMIN_USER:'admin',ADMIN_PASSWORD:'a'.repeat(32)};
const request=(path,method='GET',data,auth=false)=>app.fetch(new Request('https://test.example'+path,{method,headers:{Origin:'https://test.example','Content-Type':'application/json',...(auth?{Authorization:'Basic '+btoa('admin:'+'a'.repeat(32))}:{})},...(data?{body:JSON.stringify(data)}:{})}),popupEnv);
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
