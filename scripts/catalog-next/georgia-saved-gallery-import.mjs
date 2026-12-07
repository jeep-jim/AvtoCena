import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {createAndVerifyParserImmutable} from './parser-market-immutable-write.mjs';
import {parseAutoPapaSavedGallery} from './georgia-autopapa-gallery.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_saved_gallery_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const SHA=/^[a-f0-9]{64}$/;
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

/** This is the exact body already obtained by the authorized observation.
 * Its old observation time is retained. Issuing an upload capability, a new
 * ingress owner or a new derivative does not turn it into another source GET. */
export const GEORGIA_SAVED_GALLERY_900410=freeze({
  sourceId:'autopapa_georgia_open',sourceOfferId:'900410',offerId:'e9d3c1484e17b816f8a8be2a',
  sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/900410',observedAt:'2026-12-07T01:24:11.350Z',
  body:{bytes:54708,sha256:'97915100374c2adbd4648c870a5102ddd6d980b2cacd7059831a65d107f7789b'},
  imageCount:18,gallerySha256:'ed7970a33ac5322f44340c224cfc64aac20a65d56d20788a94cb76c7794558a8',
});

export function checkedGeorgiaSavedGalleryInput(input,expectedGallery){
  const owner=input?.owner;
  need(input&&Object.keys(input).sort().join(',')==='key,owner'&&owner
    &&Object.keys(owner).sort().join(',')==='attempt,revision,runId'&&owner.attempt==='1','input');
  const sourceRoot=parserSourceRoot('georgia',owner);
  need(expectedGallery?.sourceId==='autopapa_georgia_open'&&/^[1-9]\d*$/.test(expectedGallery.sourceOfferId??'')
    &&input.key===sourceRoot+'raw/autopapa-detail/'+expectedGallery.sourceOfferId+'.bin','input_key');
  return freeze(structuredClone(input));
}

/** Import one explicitly pinned saved response. Private readback and immutable
 * raw-journal retention both precede decoding. This capability has no source,
 * FX, listing, state, host or publication transport. */
export async function importGeorgiaSavedGallery({input,expectedGallery,inputStorage,storage,directory,
  contentType='text/html; charset=utf-8',assertAuthority=async()=>{}}={}){
  const expected=freeze(structuredClone(expectedGallery)),checked=checkedGeorgiaSavedGalleryInput(input,expected);
  need(expected.offerId===hash(expected.sourceId+':'+expected.sourceOfferId).slice(0,24)
    &&Number.isSafeInteger(expected.body?.bytes)&&expected.body.bytes>0&&expected.body.bytes<=4*1024*1024
    &&SHA.test(expected.body?.sha256??'')&&Number.isSafeInteger(expected.imageCount)&&expected.imageCount>0
    &&SHA.test(expected.gallerySha256??'')&&contentType==='text/html; charset=utf-8','expected');
  need(path.isAbsolute(directory)&&path.normalize(directory)===directory&&await fs.realpath(directory)===directory,'directory');
  const guard=async()=>need(await assertAuthority()!==false,'authority');
  await guard();need((await inputStorage.assertPrivateBucket())?.verified===true,'input_privacy');
  const read=await inputStorage.read(checked.key);
  need(read?.found===true&&Buffer.isBuffer(read.data),'input_missing');const bytes=Buffer.from(read.data);
  need(bytes.length===expected.body.bytes&&hash(bytes)===expected.body.sha256,'input_checksum');
  await guard();need((await storage.assertPrivateBucket())?.verified===true,'journal_privacy');
  const raw={version:1,sourceOfferId:expected.sourceOfferId,offerId:expected.offerId,sourceUrl:expected.sourceUrl,
    observedAt:expected.observedAt,responseUrl:expected.sourceUrl,httpStatus:200,contentType,
    body:{...expected.body,base64:bytes.toString('base64')}};
  const journal=Buffer.from(JSON.stringify(raw)+'\n'),filename=path.join(directory,'GALLERY_SOURCE.ndjson');
  await fs.writeFile(filename,journal,{flag:'wx',mode:0o600});
  const packed=gzipSync(journal,{level:6}),encoding=packed.length<journal.length?'gzip':'identity';
  const encoded=encoding==='gzip'?packed:journal,sha256=hash(encoded);
  const key=storage.root+'/files/GALLERY_SOURCE.ndjson/0-'+sha256;
  const retained=await createAndVerifyParserImmutable({market:'georgia',key,bytes:encoded,assertAuthority:guard,
    storage:{read:async(name,options)=>{try{return (await storage.getBinary(name,options)).data;}
      catch(error){if(error.message==='parser_private_read_missing')return null;throw error;}},
    create:(name,body,condition,options)=>storage.putBinary(name,body,'application/octet-stream',condition,options)}});
  need(Buffer.isBuffer(retained.data)&&retained.data.length===encoded.length&&hash(retained.data)===sha256,'journal_readback');
  const decoded=encoding==='gzip'?gunzipSync(retained.data,{maxOutputLength:8*1024*1024}):retained.data;
  need(decoded.equals(journal),'journal_raw_readback');
  await fs.chmod(filename,0o400);await guard();
  // The parser sees only the just retained original response, never a synthetic
  // HTTP receipt or a response reconstructed from normalized card photos.
  const gallery=parseAutoPapaSavedGallery({...raw,bytes,expectedBytes:expected.body.bytes,expectedSha256:expected.body.sha256});
  need(gallery.images.length===expected.imageCount&&gallery.gallerySha256===expected.gallerySha256
    &&same(gallery.body,expected.body),'gallery_pin');
  const record={...raw,body:{...expected.body},gallery,errorCode:null};
  const gallerySourceFile={filename,name:'GALLERY_SOURCE.ndjson',bytes:journal.length,sha256:hash(journal),
    parts:[{key,bytes:encoded.length,sha256,encoding,rawBytes:journal.length,rawSha256:hash(journal)}],durableReadbackVerified:true};
  need((await storage.assertPrivateBucket())?.verified===true,'journal_privacy');await guard();
  return {kind:'georgia-saved-single-gallery-import-v1',input:checked,expectedGallery:expected,
    inputReadbackVerified:true,galleryRecords:[record],gallerySourceFile:freeze(gallerySourceFile),
    sourceRequests:0,historicalFxRequests:0,importedRows:1,imageCount:gallery.images.length,gallerySha256:gallery.gallerySha256};
}
