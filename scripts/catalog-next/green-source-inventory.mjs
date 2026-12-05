import {createHash} from 'node:crypto';
import {openGreenSavedSource,greenSavedSourceRoot} from './green-saved-source.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_source_inventory_'+code);};

/** Enumerate only bytes traversed by the actual complete-source verifier.
 * No provider request, storage list, mutation or inferred historical key. */
export async function greenSavedSourceInventory({storage,source,reference}) {
  need(source?.kind==='green-generation-source-v1'&&source.market==='green'
    &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
    &&greenSavedSourceRoot(source.sourceIdentity)===source.sourceRoot,'binding');
  const objects=new Map();
  const verified=await openGreenSavedSource({identity:source.sourceIdentity,
    expectedCollectionSha256:source.sourceCollectionSha,storage:{
      root:source.sourceRoot,assertPrivateBucket:()=>storage.assertPrivateBucket(),
      async read(key){
        need(key.startsWith(source.sourceRoot),'scope');const row=await storage.read(key);
        if(!row.found)return null;
        need(typeof row.etag==='string'&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(row.etag),'etag');
        const observed={key,etag:row.etag,bytes:row.data.length,sha256:hash(row.data)};
        const prior=objects.get(key);need(!prior||JSON.stringify(prior)===JSON.stringify(observed),'changed');
        objects.set(key,observed);return row.data;
      },
    }});
  need(verified.captureComplete===true&&verified.sourceObservedAt===reference.sourceObservedAt
    &&JSON.stringify(verified.paginationProof)===JSON.stringify(source.paginationProof),'proof');
  return {objects:[...objects.values()],captureComplete:true,sourceCount:verified.sourceCount};
}
