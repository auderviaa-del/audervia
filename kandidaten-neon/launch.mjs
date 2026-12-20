import http from 'node:http';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
if(process.env.DATABASE_URL){
 const child=spawn(process.execPath,['server.mjs'],{stdio:'inherit'});
 process.on('SIGTERM',()=>child.kill('SIGTERM'));
 child.on('exit',code=>process.exit(code??1));
}else{
 const banner='<div style="background:#fff1cd;color:#152842;padding:16px;text-align:center;font-weight:600"><span data-en="Preview only. Applications are closed on this page.">Previzualizare. Nu se pot trimite candidaturi pe această pagină.</span> <a style="color:#124996;text-decoration:underline" href="https://audervia-candidati.onrender.com/"><span data-en="Apply on our active site">Aplică pe site-ul activ</span></a></div>';
 const html=readFileSync('index.html','utf8').replace('</header>','</header>'+banner).replace('<form id="candidate"',banner+'<form inert id="candidate"').replace('<form id="admin-login-form"','<form inert id="admin-login-form"').replaceAll('type="submit"','type="submit" disabled');
 if(!html.includes('<form inert id="candidate"'))throw Error('Preview unavailable');
 http.createServer((req,res)=>{
   res.setHeader('Cache-Control','no-store');
   res.setHeader('X-Robots-Tag','noindex');
   res.setHeader('Content-Security-Policy',"connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
   const path=req.url.split('?')[0];
   if(path==='/healthz')return res.end('Preview');
   if(!['/','/index.html','/candidati.html'].includes(path)){res.writeHead(404);return res.end();}
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end(html);
 }).listen(Number(process.env.PORT||3000),'0.0.0.0');
}
