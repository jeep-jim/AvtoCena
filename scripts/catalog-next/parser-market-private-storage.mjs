import {createHash} from 'node:crypto';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');
const need = (v,c) => { if (!v) throw Error('parser_private_' + c); };
export const parserGenerationRoot=(market,owner)=>parserMarketScope(market).generationRoot(owner);
/** Immutable capability for one generation; state pointers and source keys
 * cannot be written through it. Reuse requires identical private readback. */
export function createPrivateParserGenerationStorage({market,owner,storage = createParserMarketRegStorage({market})} = {}) {
  const scope=parserMarketScope(market),root = parserGenerationRoot(market,owner);
  need(storage.market===market,'storage_market');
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
