export async function validate(form,reply){
 const field=(k)=>{const v=form.get(k);return typeof v==="string"?v.trim():"";};
 if(field("website"))return reply(400,{error:"Ongeldige aanvraag."});
 const naam=field("naam"),email=field("email").toLowerCase(),telefoon=field("telefoon"),ervaring=field("ervaring"),rol="Kandidaat NL (RO/EN)";
 const sectors=form.getAll("sector").map(String), allowed=["construction","logistics","warehouse","production","food","agriculture","greenhouse","cleaning","hospitality","metal","welding","electrical","plumbing","painting","carpentry","roofing","scaffolding","roadworks","installation","automotive","drivers","forklift","packaging","recycling","landscaping","moving","shipyard","assembly","maintenance","other"];
 const levels=["none","basic","intermediate","advanced","native"];
 const lang=["ro","en","nl"].map(k=>[k,field("lang_"+k)]);
 const options={ervaring:["none","lt1","1-3","3-5","5+"],location:["ro","nl","other"],workright:["yes","no","unsure"],housing:["yes","no","unsure"],transport:["yes","no","unsure"],license:["none","B","BE","C","CE","D","other"],shift:["any","day","night","weekend"],vca:["yes","no","expired","unsure",""],forklift_cert:["yes","no","expired","unsure",""]};
 if(!naam||naam.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!telefoon||telefoon.length>40||field("privacy")!=="yes"||!sectors.length||sectors.length>allowed.length||sectors.some(x=>!allowed.includes(x))||lang.some(x=>!levels.includes(x[1]))||Object.entries(options).some(([k,v])=>!v.includes(field(k)))||!field("available")||!/^\d{4}-\d{2}-\d{2}$/.test(field("available"))||field("other_sector").length>160||(sectors.includes("other")&&!field("other_sector"))||field("other_lang").length>160||field("skills").length>900||field("notes").length>1000||field("city").length>100||field("certs").length>300)return reply(400,{error:"INVALID_FORM"});
 const building=["construction","metal","welding","electrical","plumbing","painting","carpentry","roofing","scaffolding","roadworks","installation","shipyard","maintenance"];
 if(sectors.some(x=>building.includes(x))&&!field("vca"))return reply(400,{error:"INVALID_FORM"});
 const salesaanpak=JSON.stringify({sectoren:[...new Set(sectors)],anders:field("other_sector"),talen:Object.fromEntries(lang),andere_talen:field("other_lang"),vaardigheden:field("skills"),certificaten:field("certs"),vca:field("vca"),heftruckcertificaat:field("forklift_cert"),rijbewijs:field("license")},null,2);
 const toelichting=JSON.stringify({locatie:field("location"),plaats:field("city"),werkrecht_NL:field("workright"),beschikbaar_vanaf:field("available"),huisvesting_nodig:field("housing"),eigen_vervoer:field("transport"),diensten:field("shift"),opmerking:field("notes"),privacy_gelezen:"RO-EN-Neon-v1",formulier_taal:field("form_lang")==="en"?"en":"ro"},null,2);
 const cv=form.get("cv");
 if(!(cv instanceof File)||cv.size<5||cv.size>5*1024*1024||cv.type!=="application/pdf"||!cv.name.toLowerCase().endsWith(".pdf")||new TextDecoder().decode(await cv.slice(0,5).arrayBuffer())!=="%PDF-")return reply(400,{error:"INVALID_PDF"});
 return {data:{naam,email,telefoon,rol,ervaring,salesaanpak,toelichting},pdf:Buffer.from(await cv.arrayBuffer())};
}
