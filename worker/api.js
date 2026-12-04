const owner='armedias007@gmail.com';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export default {async fetch(req,env){const u=new URL(req.url);try{
if(u.pathname==='/api/catalog'){
if(req.method==='GET'){const row=await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('main').first();return json(row?JSON.parse(row.payload):[])}
if(req.method!=='PUT')return json({error:'Method not allowed'},405);
if(req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==owner)return json({error:'Administrator access required'},403);
if(req.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);
const data=await req.json();if(!Array.isArray(data)||data.length>100) return json({error:'Invalid catalog'},400);
const ids=new Set();for(const f of data){if(typeof f.id!=='string'||! /^[a-z0-9-]{1,60}$/.test(f.id)||ids.has(f.id)||typeof f.name!=='string'||!f.name.trim()||f.name.length>100||typeof f.description!=='string'||f.description.length>2000||!Number.isInteger(f.order)||f.order<1||f.order>999)return json({error:'Invalid firm fields'},400);ids.add(f.id);for(const field of ['url','offerUrl'])if(f[field]){const link=new URL(f[field]);if(link.protocol!=='https:'||link.username||link.password)return json({error:'Use HTTPS partner links'},400)}if((f.code||'').length>80||(f.offer||'').length>300)return json({error:'Offer too long'},400);if(f.expires&&isNaN(Date.parse(f.expires)))return json({error:'Invalid expiry'},400)}
await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind('main',JSON.stringify(data),new Date().toISOString()).run();return json({ok:true})}
if(u.pathname==='/api/me')return json({admin:req.headers.get('oai-authenticated-user-email')?.toLowerCase()===owner});
if(u.pathname.startsWith('/admin')&&req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==owner)return new Response('Administrator sign-in required. <a href="/signin-with-chatgpt?return_to=%2Fadmin%2F">Sign in with ChatGPT</a>',{status:403,headers:{'Content-Type':'text/html'}});
const key=u.pathname.startsWith('/admin')?'/admin/index.html':u.pathname==='/'?'/index.html':u.pathname;const a=assets[key];if(!a)return new Response('Not found',{status:404});return new Response(Uint8Array.from(atob(a.data),c=>c.charCodeAt(0)),{headers:{'Content-Type':a.type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}})
}catch(e){return json({error:'Unable to complete request. Check your data or retry.'},500)}}};
