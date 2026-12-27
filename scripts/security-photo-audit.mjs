// Bounded read-only audit: no source image downloads, customer data, writes or load generation.
import fs from 'node:fs';
import {resolve4,resolveNs} from 'node:dns/promises';
const report={at:new Date().toISOString(),scope:'Read-only snapshot; not a penetration or load test',dns:{},http:[],markets:[]};
const out='artifacts/security-photo-audit';fs.mkdirSync(out,{recursive:true});
for(const [key,fn] of [['addresses',resolve4],['nameservers',resolveNs]])try{report.dns[key]=await fn('avtocena.com')}catch(e){report.dns[key]={error:e.code}}
for(const path of ['/api/health','/crm','/api/crm/inbox']){
 try{const r=await fetch('https://avtocena.com'+path,{redirect:'manual',signal:AbortSignal.timeout(40000)});const row={path,status:r.status,headers:Object.fromEntries(['server','cf-ray','cf-cache-status','cache-control','x-content-type-options','x-frame-options','content-security-policy','referrer-policy','strict-transport-security','x-robots-tag','location'].map(k=>[k,r.headers.get(k)]))};if(path==='/api/health')row.health=await r.json();else await r.body?.cancel();report.http.push(row)}catch(e){report.http.push({path,error:String(e)})}
}
for(const market of ['japan','china','korea','uae','europe','georgia']){
 try{const r=await fetch(`https://avtocena.com/api/catalog/search?market=${market}&pageSize=2`,{signal:AbortSignal.timeout(40000)});if(!r.ok)throw Error('http_'+r.status);const d=await r.json();const items=(d.items||[]).slice(0,2).map(x=>{const images=(x.images||[]).map(v=>typeof v==='string'?v:v.url).filter(Boolean);return{id:x.id,images,hosts:[...new Set(images.map(u=>new URL(u,'https://avtocena.com').host))]}});report.markets.push({market,items});}catch(e){report.markets.push({market,error:String(e)})}
}
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
