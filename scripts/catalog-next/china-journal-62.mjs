// Run 49523848950, Actions artifact 16902134940, SHA256
// 363122dc4b69605e49177611b3481890689cc15a2c192489c849332ca0c269be.
// Only reuse verified, nonterminal supplier responses from this exact parent.
// No cached offers, prices, terminal response, host state or publication proof.
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {restorePrivateChinaGeneration} from './private-generation.mjs';
import {openLocalRefreshedChinaSource} from './refresh-china-source.mjs';

const base=Object.freeze({
  generationId:'gen_china_49021016155_1',
  receiptSha256:'ad7ea821405033258ba2b480bab97e42a5b5016c45e2b57896e4fdcb0cb42326',
  sourceDescriptorSha256:'fb5f95281991be8482feea9401099b7900da24d4fffb37d02ee15e5b230debed',
  sourceCursor:13778205,sourceObservedAt:'2026-12-12T21:38:05.153Z'
});
const owner=Object.freeze({runId:'49523848950',attempt:'1',revision:'b70c19c8e8d1d018104f044c204d9c2aab668905'});
const receipt='fce53e02c241e1279637649fe9d04904fe5b421eaddbfcc51e82c6b2a3002cf6';
const descriptor='d733da7736338caf9c33f68f8d732af09ef8ebbe9d3a746861fc2829f18784ce';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=ok=>{if(!ok)throw Error('china_journal_62_identity');};
export function matchesJournalParent(input){
  return input?.kind==='accepted-generation' && input.owner?.runId==='49021016155'
    && input.owner.attempt==='1' && input.owner.revision==='c0b9beeb2b74229700187fa87619dc35b20a6daf'
    && Object.entries(base).every(([k,v])=>input[k]===v);
}

export function verifiedPageReader(source, saved){
  const lineage=saved.lineage;
  need(saved.complete===true && lineage.inputPrivateReceiptSha256===source.receiptSha256
    && lineage.baseDescriptorSha256===(source.descriptorSha256??null)
    && lineage.baseSourceManifestSha256===sha(JSON.stringify(source.manifest))
    && lineage.initialCursor===source.manifest.source.cursor && lineage.baseSourceObservedAt===source.manifest.sourceObservedAt
    && saved.manifest.source.snapshotBinding===source.manifest.source.snapshotBinding
    && saved.manifest.supplierLatestVerified===true && lineage.terminalCursor===saved.manifest.source.cursor
    && lineage.pages>1);
  const db=new DatabaseSync(saved.paths.database,{readOnly:true,allowExtension:false});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN');
    const get=db.prepare('SELECT * FROM change_pages WHERE sequence=?');
    let sequence=0;
    return {
      read(cursor){
        // The collector always asks the supplier at and beyond the old end.
        if(sequence===lineage.pages-1){need(cursor>=lineage.terminalCursor);return null;}
        const row=get.get(sequence);
        need(row && row.requested_cursor===cursor && row.next_cursor>cursor
          && row.next_cursor<=lineage.terminalCursor && sha(row.payload)===row.payload_sha256);
        const payload=JSON.parse(row.payload);
        need(payload.result?.length>0 && payload.meta?.cur_change_id===cursor
          && payload.meta.next_change_id===row.next_cursor);
        sequence++;
        return {payload,observedAt:row.observed_at};
      },
      count:()=>sequence,close:()=>db.close()
    };
  }catch(error){db.close();throw error;}
}

export async function openJournal62({input,source,storageFor,outputDirectory,checkControl,onProgress}){
  if(!matchesJournalParent(input))return null;
  await checkControl(true);
  const storage=await storageFor(owner);
  const result=await restorePrivateChinaGeneration({storage,owner,expectedReceiptSha256:receipt,outputDirectory,
    names:['SOURCE.json','source.sqlite'],onProgress:async event=>{await checkControl();await onProgress(event);}});
  const binding=result.receipt.binding;
  need(binding.generationId==='gen_china_49523848950_1' && binding.runtimeSha==='d473c3d1037ed4607bff533a5102596ba202f5ab'
    && binding.sourceDescriptorSha256===descriptor
    && binding.generationManifestSha256==='024deb9c21b63fd1896117fe7b7ec272e0f42ef8b01eebc6593c2d9895261f7e');
  const saved=await openLocalRefreshedChinaSource({descriptorPath:result.paths['SOURCE.json'],expectedSha256:descriptor});
  need(saved.manifest.source.cursor===13850413 && saved.manifest.sourceObservedAt==='2026-12-15T14:04:34.694Z');
  await checkControl(true);
  return verifiedPageReader(source,saved);
}
