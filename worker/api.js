async function authorized(req,env){
 if(!env.ADMIN_USER||!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<24)return false;
 const actual=req.headers.get('Authorization')||'';
 const expected='Basic '+btoa(env.ADMIN_USER+':'+env.ADMIN_PASSWORD);
 const digest=async x=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)));
 const a=await digest(actual),b=await digest(expected);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
const login=()=>new Response('Administrator authentication required',{status:401,headers:{'WWW-Authenticate':'Basic realm="FundedFauj admin", charset="UTF-8"','Cache-Control':'no-store'}});
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export default {async fetch(req,env){const u=new URL(req.url);try{
if(u.pathname==='/api/popup'){
 if(req.method==='GET'){const r=await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('popup').first();return json(r?JSON.parse(r.payload):{enabled:false})}
 if(req.method!=='PUT')return json({error:'Method not allowed'},405);
 if(!await authorized(req,env))return login();
 if(req.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);
 const p=await req.json();if(!['community','signup'].includes(p.type)||typeof p.title!=='string'||p.title.length>120||typeof p.message!=='string'||p.message.length>500)return json({error:'Invalid popup'},400);
 if(p.type==='community'){const url=new URL(p.url);if(url.protocol!=='https:'||url.username||url.password)return json({error:'Use an HTTPS community URL'},400)}
 const clean={enabled:!!p.enabled,type:p.type,title:p.title,message:p.message,url:p.type==='community'?p.url:'',delay:6};
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind('popup',JSON.stringify(clean),new Date().toISOString()).run();return json({ok:true})}
if(u.pathname==='/api/leads'){
 if(req.method==='GET'){if(!await authorized(req,env))return login();const r=await env.DB.prepare('SELECT payload,updated_at FROM catalog WHERE id LIKE ? ORDER BY updated_at DESC LIMIT 500').bind('lead-%').all();return json(r.results)}
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);
 const p=await req.json();if(typeof p.name!=='string'||p.name.length<1||p.name.length>100||typeof p.email!=='string'||p.email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)||p.consent!==true||p.website)return json({error:'Check your details and consent'},400);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.email.toLowerCase())))).map(x=>x.toString(16).padStart(2,'0')).join('');
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').bind('lead-'+hash,JSON.stringify({name:p.name,email:p.email,consent:true}),new Date().toISOString()).run();return json({ok:true})}
if(u.pathname==='/api/catalog'){
if(req.method==='GET'){const row=await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('main').first();return json(row?JSON.parse(row.payload):[])}
if(req.method!=='PUT')return json({error:'Method not allowed'},405);
if(!await authorized(req,env))return json({error:'Administrator access required'},403);
if(req.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);
const data=await req.json();if(!Array.isArray(data)||data.length>100) return json({error:'Invalid catalog'},400);
const ids=new Set();for(const f of data){if(typeof f.id!=='string'||! /^[a-z0-9-]{1,60}$/.test(f.id)||ids.has(f.id)||typeof f.name!=='string'||!f.name.trim()||f.name.length>100||typeof f.description!=='string'||f.description.length>2000||!Number.isInteger(f.order)||f.order<1||f.order>999)return json({error:'Invalid firm fields'},400);ids.add(f.id);for(const field of ['url','offerUrl'])if(f[field]){const link=new URL(f[field]);if(link.protocol!=='https:'||link.username||link.password)return json({error:'Use HTTPS partner links'},400)}if((f.code||'').length>80||(f.offer||'').length>300)return json({error:'Offer too long'},400);if(f.expires&&isNaN(Date.parse(f.expires)))return json({error:'Invalid expiry'},400)}
await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind('main',JSON.stringify(data),new Date().toISOString()).run();return json({ok:true})}
if(u.pathname==='/api/me')return json({admin:await authorized(req,env)});
if(u.pathname.startsWith('/admin')&&!await authorized(req,env))return login();
const key=u.pathname.startsWith('/admin')?'/admin/index.html':u.pathname==='/'?'/index.html':u.pathname;const a=assets[key];if(!a)return new Response('Not found',{status:404});return new Response(Uint8Array.from(atob(a.data),c=>c.charCodeAt(0)),{headers:{'Content-Type':a.type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}})
}catch(e){return json({error:'Unable to complete request. Check your data or retry.'},500)}}};
