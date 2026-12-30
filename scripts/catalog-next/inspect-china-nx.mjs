import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createDailyStateReader} from './inspect-china-daily-46291804670-state.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createPrivateChinaGenerationStorage} from './generation-storage.mjs';
import {restorePrivateChinaGeneration} from './private-generation.mjs';
const check=ok=>{if(!ok)throw Error('invalid')};
const env=process.env;
function verify(){
 check(env.GITHUB_JOB==='inspect'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/inspect-china-nx.yml@refs/heads/main');
 verifyReadonlyInvocation({root:process.cwd(),env,markerPath:'.github/market-runs/inspect-china-nx.json',operation:'inspect-china-nx'});
}
function summary(db){
 db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN');
 return ['60889482','60883079'].map(id=>{
 const stats=db.prepare("SELECT count(*) events,count(case when change_type='removed' then 1 end) removals,count(case when change_type='added' then 1 end) additions,count(case when change_type='changed' then 1 end) changes FROM change_events WHERE source_offer_id=?").get(id);
 const presence=table=>!!db.prepare('SELECT 1 FROM '+table+' WHERE source_offer_id=?').get(id);
 return {id,before:presence('base_ids'),after:presence('offers'),...stats};
 });
}
let phase='verify';
async function run(){
 verify();
 if(process.argv[2]==='--verify'){
  const db=new DatabaseSync(':memory:');
  db.exec("create table offers(source_offer_id text);create table base_ids(source_offer_id text);create table change_events(source_offer_id text,change_type text);insert into base_ids values('60889482');insert into change_events values('60889482','removed'),('123','removed')");
  const [a,b]=summary(db);check(a.before&&!a.after&&a.removals===1&&b.events===0);db.close();return;
 }
 check(process.argv[2]==='--inspect');
 phase='state';
 const reader=createDailyStateReader();check((await reader.assertPrivateBucket()).verified===true);
 const c=(await reader.read('accepted')).value.current;
 check(c.generationId==='gen_china_51359439114_1'&&c.owner.runId==='51359439114');
 phase='restore';
 const dir=await fs.mkdtemp(path.join(env.RUNNER_TEMP,'nx-audit-'));
 try{
 const owner=c.owner;
 const storage=createPrivateChinaGenerationStorage({owner,fetcher:(url,init)=>{check(init.method==='GET');return fetch(url,init)}});
 const r=await restorePrivateChinaGeneration({storage,owner,expectedReceiptSha256:c.receiptSha256,outputDirectory:path.join(dir,'source'),names:['SOURCE.json','source.sqlite']});
 phase='binding';
 check(r.receipt.binding.generationId===c.generationId&&r.receipt.binding.sourceDescriptorSha256===c.sourceDescriptorSha256);
 const d=JSON.parse(await fs.readFile(r.paths['SOURCE.json'],'utf8'));
 check(d.file.sha256===r.receipt.files.find(x=>x.name==='source.sqlite').sha256);
 phase='events';
 const db=new DatabaseSync(r.paths['source.sqlite'],{readOnly:true,allowExtension:false});
 try{
 const rows=summary(db);
 check(db.prepare('SELECT count(*) n FROM change_events').get().n===d.lineage.uniqueEvents);
 console.log(JSON.stringify({generation:c.generationId,rows}));
 }finally{db.close()}
 }finally{await fs.rm(dir,{recursive:true,force:true})}
}
run().catch(()=>{console.error('nx_check_'+phase);process.exitCode=1});
