import http from 'node:http';
import {readFileSync} from 'node:fs';
import {randomUUID, randomBytes, createHmac, createHash, timingSafeEqual, scryptSync} from 'node:crypto';
import {validate} from './validate.mjs';

const html=readFileSync(new URL('./index.html',import.meta.url));
const sha=s=>createHash('sha256').update(s).digest();
export async function makeServer({db,admin,secret}) {
 const sign=s=>createHmac('sha256',secret).update(s).digest('hex');
 const q=db.query;
 await q("CREATE TABLE IF NOT EXISTS av2_forms (id text primary key, created bigint not null, details text not null, cv bytea not null, status text default 'Nieuw', notes text default '')");
 await q("CREATE TABLE IF NOT EXISTS av2_limits (nonce text primary key, t bigint not null, who text not null)");
 await q("CREATE TABLE IF NOT EXISTS av2_calls (id text primary key REFERENCES av2_forms(id) ON DELETE CASCADE, call_status text not null, call_at bigint not null)");
 const sessionPasswordOK=password=>{
   if(typeof password!=='string'||password.length>72)return false;
   if(admin.startsWith('scrypt$')){
     const [,salt,digest]=admin.split('$');
     if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{64}$/.test(digest))return false;
     return timingSafeEqual(scryptSync(password,salt,32),Buffer.from(digest,'hex'));
   }
   return timingSafeEqual(sha(password),sha(admin));
 };
 const callStatuses=['Niet gebeld','Gebeld','Geen gehoor','Terugbellen','Geen interesse'];
 const rowData=r=>({...JSON.parse(r.details),id:r.id,aangemaakt_op:new Date(Number(r.created)).toISOString(),status:r.status,interne_notities:r.notes,heeft_cv:true,belstatus:r.call_status||'Niet gebeld',belmoment:r.call_at?new Date(Number(r.call_at)).toISOString():null});
 const rowSelect='SELECT f.id, f.created, f.details, f.status, f.notes, c.call_status, c.call_at FROM av2_forms f LEFT JOIN av2_calls c ON f.id=c.id';
 const sessions=new Map();
 let attempts=[],active=0;
 async function manage(body,token,reply){
   const {action,id,password,status,notes,page}=body;
   const now=Date.now();
   for(const [k,v] of sessions)if(v<=now)sessions.delete(k);
   if(action==='login'){
     attempts=attempts.filter(t=>now-t<900000);
     if(attempts.length>=8)return reply(429,{error:'Probeer later opnieuw.'});
     if(!sessionPasswordOK(password)){
       attempts.push(now);return reply(401,{error:'Onjuist wachtwoord.'});
     }
     const session=randomBytes(32).toString('hex');
     sessions.set(session,now+1800000);
     return reply(200,{session,expiresIn:1800});
   }
   if(!sessions.has(token))return reply(401,{error:'Sessie verlopen.'});
   if(action==='logout'){sessions.delete(token);return reply(200,{ok:true});}
   if(action==='list'&&Number.isSafeInteger(page)&&page>=0&&page<1000000){
     const limit=body.limit===200?200:25;
     const rows=await q(rowSelect+' ORDER BY f.created DESC,f.id LIMIT ? OFFSET ?',[limit,limit*page]);
     return reply(200,{count:Number((await q('SELECT count(*) AS n FROM av2_forms'))[0].n),rows:rows.map(rowData)});
   }
   if(action==='calls'){
     const entries=body.entries;
     if(!Array.isArray(entries)||!entries.length||entries.length>300||entries.some(e=>!e||typeof e.id!=='string'||!/^[a-f0-9-]{36}$/.test(e.id)||!callStatuses.includes(e.status))||new Set(entries.map(e=>e.id)).size!==entries.length)return reply(400,{error:'Ongeldige belstatus of dubbele invoer.'});
     const updated=await db.transaction(async query=>{
       let n=0;
       for(const entry of entries){
         const rows=await query('INSERT INTO av2_calls(id,call_status,call_at) SELECT id,?,? FROM av2_forms WHERE id=? ON CONFLICT(id) DO UPDATE SET call_status=excluded.call_status,call_at=excluded.call_at RETURNING id',[entry.status,now,entry.id]);
         n+=rows.length;
       }
       return n;
     });
     return reply(200,{updated});
   }
   if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return reply(400,{});
   let rows;
   if(action==='get'){const [r]=await q(rowSelect+' WHERE f.id=?',[id]);return r?reply(200,rowData(r)):reply(404,{});}
   if(action==='withdraw'){
     const [item]=await q('SELECT details FROM av2_forms WHERE id=?',[id]);
     if(!item)return reply(404,{});
     const data=JSON.parse(item.details);
     data.consent={...data.consent,allowed:false,withdrawnAt:data.consent?.withdrawnAt||new Date().toISOString()};
     await q('UPDATE av2_forms SET details=? WHERE id=?',[JSON.stringify(data),id]);
     return reply(200,{ok:true});
   }
   if(action==='download'){
     const [item]=await q('SELECT cv FROM av2_forms WHERE id=?',[id]);
     return item?reply(200,Buffer.from(item.cv)):reply(404,{});
   }
   if(action==='delete'){await q('DELETE FROM av2_calls WHERE id=?',[id]);rows=await q('DELETE FROM av2_forms WHERE id=? RETURNING id',[id]);}
   else if(action==='update'&&['Nieuw','In behandeling','Goedgekeurd','Afgewezen'].includes(status)&&typeof notes==='string'&&notes.length<=4000)
     rows=await q('UPDATE av2_forms SET status=?, notes=? WHERE id=? RETURNING id',[status,notes,id]);
   else return reply(400,{});
   return rows.length?reply(200,{ok:true}):reply(404,{});
 }
 return http.createServer(async(req,res)=>{
   const reply=(status,data)=>{
     const pdf=Buffer.isBuffer(data);
     res.writeHead(status,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
       'Content-Type':pdf?'application/pdf':'application/json',...(pdf?{'Content-Disposition':'attachment; filename="cv.pdf"'}:{})});
     res.end(pdf?data:JSON.stringify(data));
   };
   const path=req.url.split('?')[0];
   if(req.method==='GET'&&path==='/healthz')return reply(200,{ok:true});
   if(['GET','HEAD'].includes(req.method)&&['/','/index.html','/candidati.html'].includes(path)){
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Referrer-Policy':'no-referrer'});
     return res.end(html);
   }
   const apply=path==='/api/apply';
   if(apply&&req.method==='GET'){
     const msg=randomUUID()+'.'+Date.now();
     return reply(200,{challenge:msg+'.'+sign(msg),difficulty:16});
   }
   if(req.method!=='POST'||(!apply&&path!=='/api/admin'))return reply(404,{});
   if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return reply(403,{});
   const type=req.headers['content-type']||'';
   if(!type.startsWith(apply?'multipart/form-data;':'application/json'))return reply(415,{});
   const challenge=req.headers['x-audervia-challenge']||'',proof=req.headers['x-audervia-proof']||'';
   const [nonce,t,mac]=challenge.split('.');
   if(apply&&(!/^[a-f0-9-]{36}\.\d{13}\.[a-f0-9]{64}$/.test(challenge)||Math.abs(Date.now()-Number(t))>600000||mac!==sign(nonce+'.'+t)||!/^\d{1,10}$/.test(proof)||sha(challenge+':'+proof).readUInt16BE()!==0))return reply(400,{});
   if(active>=6)return reply(503,{});
   active++;
   try{
     let size=0;const chunks=[];
     for await(const part of req){size+=part.length;if(size>(apply?6291456:32768))return reply(413,{});chunks.push(part);}
     const raw=Buffer.concat(chunks);
     if(!apply)return await manage(JSON.parse(raw.toString()),req.headers['x-audervia-session'],reply);
     const form=await new Response(raw,{headers:{'Content-Type':type}}).formData();
     const input=await validate(form,reply);
     if(!input)return;
     const id=randomUUID(),who=sign('email:'+input.data.email);
     const ok=await db.transaction(async query=>{
       const now=Date.now();
       await query('DELETE FROM av2_limits WHERE t<?',[now-172800000]);
       const [counts]=await query('SELECT count(CASE WHEN t>=? THEN 1 END) AS total, count(CASE WHEN who=? THEN 1 END) AS recent FROM av2_limits',[now-86400000,who]);
       if(Number(counts.total)>=300||Number(counts.recent)>=3)return false;
       if(!(await query('INSERT INTO av2_limits(nonce,t,who) VALUES (?,?,?) ON CONFLICT DO NOTHING RETURNING nonce',[nonce,now,who])).length)return false;
       await query('INSERT INTO av2_forms(id,created,details,cv) VALUES (?,?,?,?)',[id,now,JSON.stringify(input.data),input.pdf]);
       return true;
     });
     return ok?reply(201,{ok:true,reference:id}):reply(429,{});
   }catch(e){if(!res.headersSent)reply(e instanceof SyntaxError?400:503,{error:'Verzoek mislukt.'});}
   finally{active--;}
 });
}
if(import.meta.main){
 const {DATABASE_URL,ADMIN_PASSWORD,APP_SECRET,PORT}=process.env;
 if(!DATABASE_URL||!(ADMIN_PASSWORD?.length>=16)||!(APP_SECRET?.length>=32))throw Error('Missing database or credentials');
 const url=new URL(DATABASE_URL);
 if(!url.hostname.endsWith('.neon.tech'))throw Error('Expected Neon host');
 const {Pool}=await import('pg');
 const pool=new Pool({host:url.hostname,port:5432,user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),database:decodeURIComponent(url.pathname.slice(1)),enableChannelBinding:true,ssl:{rejectUnauthorized:true},max:5,connectionTimeoutMillis:15000});
 pool.on('error',()=>console.error('Database connection interrupted'));
 const run=client=>async(sql,args=[])=>{let i=0;return (await client.query(sql.replaceAll('?',()=>'$'+(++i)),args)).rows;};
 const db={query:run(pool),transaction:async fn=>{
   const client=await pool.connect();
   try{await client.query('BEGIN');await client.query('LOCK TABLE av2_limits IN EXCLUSIVE MODE');const value=await fn(run(client));await client.query('COMMIT');return value;}
   catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 }};
 const app=await makeServer({db,admin:ADMIN_PASSWORD,secret:APP_SECRET});
 app.listen(Number(PORT||3000),'0.0.0.0');
}

