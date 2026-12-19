import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openGeorgiaPlanGuard} from '../scripts/catalog-next/georgia-cycle-entry.mjs';

test('Georgia read guard reopens every plan and rejects a changed proof, serving file or replay pin',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-plan-read-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const base='.github/operations/catalog-next',repo=fileURLToPath(new URL('../',import.meta.url));
 const directory=path.join(root,base);
 await fs.mkdir(path.join(directory,'data-serving'),{recursive:true});
 const names=['georgia-preparation-plan.json','georgia-cycle-plan.json','georgia-cycle-saved-source-plan.json','data-serving/georgia.json'];
 for(const name of names)await fs.copyFile(path.join(repo,base,name),path.join(directory,name));
 const guard=await openGeorgiaPlanGuard(root);
 const started=performance.now();
 for(let i=0;i<32;i++)await guard.verify();
 t.diagnostic('32 verified local plan reads in '+Math.round(performance.now()-started)+' ms');
 for(const name of names){
  const file=path.join(directory,name),bytes=await fs.readFile(file);
  await fs.unlink(file);
  await assert.rejects(guard.verify());
  await fs.writeFile(file,bytes);
  await guard.verify();
 }
 const serving=path.join(directory,names.at(-1)),bytes=await fs.readFile(serving);
 const changed=JSON.parse(bytes);
 changed.runtimeTree='0'.repeat(40);
 await fs.writeFile(serving,JSON.stringify(changed));
 await assert.rejects(guard.verify(),/plan_changed/);
 await fs.writeFile(serving,bytes);
 await guard.verify();
 guard.plans.servingRuntimeShas.pop();
 await assert.rejects(guard.verify(),/plan_changed/);
});
