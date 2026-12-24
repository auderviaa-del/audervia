function calendar(){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam'}).format(new Date());
 function date(s){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s)))return false;
   return new Date(s).toISOString().slice(0,10)===s;
 }
 const ago=n=>{const d=new Date(today);d.setUTCFullYear(d.getUTCFullYear()-n);return d.toISOString().slice(0,10)};
 const day=s=>Date.parse(s)/86400000;
 const iso=n=>new Date(n*86400000).toISOString().slice(0,10);
 function timeline(jobs,birth){
   if(!Array.isArray(jobs)||jobs.length>60)throw Error('jobs');
   let cursor=day(ago(5)),current=false,total=0,last=0;
   const gaps=[],rows=[];
   for(const j of jobs){
     if(!j||typeof j.current!=='boolean'||!date(j.start)||j.start<'1950-01-01'||j.start<=birth||j.start>today||!date(j.current?today:j.end)||(!j.current&&(j.end<j.start||j.end>today))||(j.current&&j.end))throw Error('dates');
     const row={};
     for(const key of ['company','position','place','tasks']){
       if(typeof j[key]!=='string'||j[key].length>(key==='tasks'?900:160))throw Error('job');
       row[key]=j[key].trim();
       if(!row[key]&&key!=='tasks')throw Error('job');
     }
     const end=j.current?today:j.end;
     rows.push({...row,start:j.start,end:j.current?null:end,current:j.current,days:day(end)-day(j.start)+1});
     current ||= j.current;
   }
   for(const j of rows.sort((a,b)=>a.start.localeCompare(b.start))){
     const a=day(j.start),b=day(j.end||today)+1;
     if(a>cursor)gaps.push(iso(cursor)+' – '+iso(a-1));
     cursor=Math.max(cursor,b);
     total+=Math.max(0,b-Math.max(a,last));last=Math.max(last,b);
   }
   if(cursor<=day(today))gaps.push(iso(cursor)+' – '+today);
   return {jobs:rows.reverse(),gaps,current,totalDays:total,asOf:today};
 }
 return {today,ago,date,timeline};
}
export async function validate(form,reply){
 const field=(k)=>{const v=form.get(k);return typeof v==="string"?v.trim():"";};
 if(field("website"))return reply(400,{error:"Ongeldige aanvraag."});
 const naam=field("naam"),email=field("email").toLowerCase(),telefoon=field("telefoon"),ervaring=field("ervaring"),rol="Kandidaat NL (RO/EN)";
 const sectors=form.getAll("sector").map(String), allowed=["construction","logistics","warehouse","production","food","agriculture","greenhouse","cleaning","hospitality","metal","welding","electrical","plumbing","painting","carpentry","roofing","scaffolding","roadworks","installation","automotive","drivers","forklift","packaging","recycling","landscaping","moving","shipyard","assembly","maintenance","other"];
 const levels=["none","basic","intermediate","advanced","native","a1","a2","b1","b2","c1","c2"];
 const lang=["ro","en","nl","de","pl"].map(k=>[k,field("lang_"+k)||(["de","pl"].includes(k)?"none":"")]);
 const options={ervaring:["none","lt1","1-3","3-5","5+"],location:["ro","nl","other"],workright:["yes","no","unsure"],housing:["single","shared","no"],transport:["yes","no","unsure"],license:"none AM A1 A2 A B BE C1 C1E C CE D1 D1E D DE T".split(" "),shift:["any","day","night","weekend"],vca:["yes","no","expired","unsure",""],forklift_cert:["yes","no","expired","unsure",""]};
 if(!naam||naam.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!telefoon||telefoon.length>40||field("privacy")!=="yes"||field("share")!=="yes"||!sectors.length||sectors.length>allowed.length||sectors.some(x=>!allowed.includes(x))||lang.some(x=>!levels.includes(x[1]))||Object.entries(options).some(([k,v])=>!v.includes(field(k)))||!field("available")||!/^\d{4}-\d{2}-\d{2}$/.test(field("available"))||field("other_sector").length>160||(sectors.includes("other")&&!field("other_sector"))||field("other_lang").length>160||field("skills").length>900||field("notes").length>1000||field("city").length>100||field("certs").length>300)return reply(400,{error:"INVALID_FORM"});
 const c=calendar(), birth=field('birth'), phone=telefoon.replace(/[\s().-]/g,'').replace(/^00/,'+');
 const invalid=()=>reply(400,{error:'INVALID_FORM'});
 const industry=['Production','Logistics','Construction','Technical','Hospitality','Transport','Automotive','Other'];
 if(!/^\+[1-9]\d{6,14}$/.test(phone)||!c.date(birth)||birth>c.ago(18)||birth<'1900-01-01'||!c.date(field('available'))||field('available')<c.today)return invalid();
 const profile={};
 for(const k of ['city','birth','nationality','gender','has_bsn','industry','target','group','education','specialty','pay','call','car','ride','country','groupCode','now','breaks','singleJob','whatsapp','summary']){
   const v=field(k);
   if(v.length>({breaks:4000,education:900,summary:900,now:500,singleJob:500}[k]||160))return invalid();
   profile[k]=v;
 }
 const p=profile;
 if(!p.city||!p.nationality||!p.target||!industry.includes(p.industry)||!['Male','Female'].includes(p.gender)||!['solo','together','prefer'].includes(p.group)||!['has_bsn','ride','car'].every(k=>['yes','no'].includes(p[k]))||(field('location')==='other'&&!p.country)||(p.group!=='solo'&&!p.groupCode)||!['en','ro'].includes(field('form_lang')))return invalid();
 let history;
 try{history=c.timeline(JSON.parse(field('jobs')),birth)}catch{return invalid()}
 if((ervaring==='none')!==(!history.jobs.length)||(!history.current&&!p.now)||(history.gaps.length&&!p.breaks)||(history.jobs.length===1&&!p.singleJob))return invalid();
 const yes=field('share')==='yes';
 const consent={allowed:yes,at:new Date().toISOString(),version:'AV-2026-12-24.1',language:field('form_lang'),scope:'I give Audervia permission to share my details and CV with relevant recruitment agencies and employers to help me find suitable work in the Netherlands. I can withdraw my consent at any time.'};
 const building=["construction","metal","welding","electrical","plumbing","painting","carpentry","roofing","scaffolding","roadworks","installation","shipyard","maintenance"];
 if(sectors.some(x=>building.includes(x))&&!field("vca"))return reply(400,{error:"INVALID_FORM"});
 const salesaanpak=JSON.stringify({sectoren:[...new Set(sectors)],anders:field("other_sector"),talen:Object.fromEntries(lang),andere_talen:field("other_lang"),vaardigheden:field("skills"),certificaten:field("certs"),vca:field("vca"),heftruckcertificaat:field("forklift_cert"),rijbewijs:field("license")},null,2);
 const toelichting=JSON.stringify({locatie:field("location"),plaats:field("city"),werkrecht_NL:field("workright"),beschikbaar_vanaf:field("available"),huisvesting_nodig:field("housing"),eigen_vervoer:field("transport"),diensten:field("shift"),opmerking:field("notes"),privacy_gelezen:"AV-2026-12-23.1",formulier_taal:field("form_lang")==="en"?"en":"ro"},null,2);
 const cv=form.get("cv");
 if(!(cv instanceof File)||cv.size<5||cv.size>5*1024*1024||cv.type!=="application/pdf"||!cv.name.toLowerCase().endsWith(".pdf")||new TextDecoder().decode(await cv.slice(0,5).arrayBuffer())!=="%PDF-")return reply(400,{error:"INVALID_PDF"});
 return {data:{naam,email,telefoon:phone,rol,ervaring,salesaanpak,toelichting,profile,history,consent},pdf:Buffer.from(await cv.arrayBuffer())};
}

