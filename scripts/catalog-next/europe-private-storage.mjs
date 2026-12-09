import {createHash} from 'node:crypto';
import {createEuropeRegStorage} from './europe-reg-storage.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');
const need = (v,c) => { if (!v) throw Error('europe_private_' + c); };
export function europeGenerationRoot(owner) {
  need(owner && /^[1-9]\d{0,19}$/.test(owner.runId ?? '') && /^[1-9]\d{0,5}$/.test(owner.attempt ?? '')
    && /^[a-f0-9]{40}$/.test(owner.revision ?? ''),'owner');
  return `catalog/market-rebuild/v1/europe/runs/${owner.runId}/${owner.attempt}/generation`;
}
/** Immutable capability for one generation; state pointers and source keys
 * cannot be written through it. Reuse requires identical private readback. */
export function createPrivateEuropeGenerationStorage({owner,storage = createEuropeRegStorage()} = {}) {
  const root = europeGenerationRoot(owner);
  const key = value => need(typeof value === 'string' && value.startsWith(root + '/')
    && (value === root + '/complete.json' || value.startsWith(root + '/files/')),'key');
  return Object.freeze({root,assertPrivateBucket:() => storage.assertPrivateBucket(),
    async getBinary(name,options) {
      key(name); const result = await storage.read(name,options); need(result.found,'read_missing');
      return {data:result.data,size:result.data.length,checksum:hash(result.data)};
    },
    async putBinary(name,bytes,contentType,condition,options) {
      key(name); need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 8*1024**2
        && ['application/json','application/octet-stream'].includes(contentType)
        && condition?.ifNoneMatch === '*' && Object.keys(condition).length === 1,'create');
      // The shared immutable helper performs exact readback and any explicitly
      // absence-proven recreation. Preserve this single PUT's safe diagnosis.
      await storage.write(name,bytes,{ifNoneMatch:'*'},options);
      return {size:bytes.length,checksum:hash(bytes)};
    },
  });
}
