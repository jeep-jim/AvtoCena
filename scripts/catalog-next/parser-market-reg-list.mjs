// Strict XML transport parsing. Separate parser market namespace; no legacy GC authority.
import assert from 'node:assert/strict';
import {parserMarketScope} from './parser-market-scope.mjs';
const MAX_XML=2*1024**2;
const integer=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const fail=code=>{throw Error('parser_storage_'+code);};
function etag(value) {
  assert.ok(typeof value==='string'&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(value),'parser_storage_etag');return value;
}
function modified(value) {const date=new Date(value);assert.ok(Number.isFinite(date.getTime())&&date.getTime()>0,'parser_storage_last_modified');return date.toISOString();}
function size(value) {assert.ok(typeof value==='string'&&/^(?:0|[1-9][0-9]*)$/.test(value)&&integer(Number(value),Number.MAX_SAFE_INTEGER),'parser_storage_size');return Number(value);}
function xmlDecode(text) {
  assert.ok(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)&&!/&(?!(?:amp|lt|gt|quot|apos|#[0-9]+|#x[a-fA-F0-9]+);)/.test(text),'parser_storage_xml_entity');
  return text.replace(/&([^;]+);/g,(_all,name)=>{
    const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(Object.hasOwn(named,name))return named[name];
    const point=name[1]==='x'?Number.parseInt(name.slice(2),16):Number(name.slice(1));
    assert.ok([9,10,13].includes(point)||point>=32&&point<=0xd7ff||point>=0xe000&&point<=0xfffd
      ||point>=0x10000&&point<=0x10ffff,'parser_storage_xml_entity');
    return String.fromCodePoint(point);
  });
}
function xmlEscape(text) {return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function xmlTree(text) {
  text=text.replace(/^\uFEFF?\s*<\?xml\s+version="1\.0"(?:\s+encoding="UTF-8")?\s*\?>/i,'');
  assert.ok(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)&&!text.includes('<!')&&!text.includes('<?'),'parser_storage_xml_declaration');
  const stack=[];let root=null,pos=0,nodes=0;
  while(pos<text.length) {
    if(text[pos]!=='<') {
      const end=text.indexOf('<',pos),next=end===-1?text.length:end,value=xmlDecode(text.slice(pos,next));
      if(stack.length)stack.at(-1).text+=value;else assert.ok(!value.trim(),'parser_storage_xml_trailing');
      pos=next;continue;
    }
    const end=text.indexOf('>',pos);assert.ok(end!==-1,'parser_storage_xml_truncated');
    const token=text.slice(pos+1,end);pos=end+1;
    if(token.startsWith('/')) {
      const node=stack.pop();assert.ok(node&&token==='/'+node.name&&(!node.children.length||!node.text.trim()),'parser_storage_xml_close');continue;
    }
    const match=/^([A-Za-z][A-Za-z0-9]*)([^<>]*?)(\/?)$/.exec(token);assert.ok(match,'parser_storage_xml_tag');
    const attributes=match[2].trim();
    assert.ok(!attributes||!stack.length&&!root&&/^xmlns=["']https?:\/\/s3\.amazonaws\.com\/doc\/2006-03-01\/["']$/.test(attributes),'parser_storage_xml_attributes');
    const node={name:match[1],children:[],text:''};
    assert.ok(++nodes<=20000&&stack.length<8,'parser_storage_xml_bound');
    if(stack.length)stack.at(-1).children.push(node);else{assert.ok(!root,'parser_storage_xml_roots');root=node;}
    if(!match[3])stack.push(node);
  }
  assert.ok(root&&stack.length===0,'parser_storage_xml_truncated');return root;
}
function scalar(node,name,required=true) {
  const values=node.children.filter(row=>row.name===name);
  assert.ok(values.length<=1&&(!required||values.length===1)&&(!values.length||!values[0].children.length),'parser_storage_xml_field');
  return values[0]?.text;
}
const schemaDiagnostics=new WeakMap();
// Only parser-created errors can expose this bounded schema metadata. XML text,
// object keys, values and continuation tokens never enter the diagnostic.
export function rawGcS3SchemaDiagnostic(error) {
  const value=error&&typeof error==='object'?schemaDiagnostics.get(error):undefined;
  return value?{...value,unknownNames:[...value.unknownNames]}:null;
}
function fields(node,names,parent) {
  const unknown=node.children.filter(row=>!names.includes(row.name));
  if(!unknown.length)return;
  const error=new Error('parser_storage_xml_unknown_field');
  if(parent==='ListBucketResult'||parent==='Contents') {
    const allNames=[...new Set(unknown.map(row=>row.name))];
    const unknownNames=allNames.filter(name=>/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(name)).slice(0,8);
    schemaDiagnostics.set(error,{parent,unknownNames,unknownFieldCount:unknown.length,
      omittedNameCount:allNames.length-unknownNames.length});
  }
  throw error;
}
function decodeListed(value,encoded) {try{return encoded?decodeURIComponent(value):value;}catch{fail('list_encoding');}}

export function parseParserObjectList(text,{market,prefix,maxKeys,cursor=null}) {
  const scope=parserMarketScope(market);scope.prefix(prefix);
  assert.ok(typeof text==='string'&&Buffer.byteLength(text)<=MAX_XML,'parser_storage_xml_size');
  const root=xmlTree(text);assert.equal(root.name,'ListBucketResult','parser_storage_list_root');
  fields(root,['Name','Prefix','MaxKeys','KeyCount','IsTruncated','Contents','ContinuationToken','NextContinuationToken','EncodingType','Delimiter','StartAfter'],'ListBucketResult');
  assert.equal(scalar(root,'Name'),'avtocena-staging-8120751','parser_storage_list_bucket');
  const encoding=scalar(root,'EncodingType',false);assert.ok(encoding===undefined||encoding==='url','parser_storage_list_encoding');
  // AWS ListObjectsV2 documents both response fields. Our request sends neither
  // parameter, so only absent/empty echoes are compatible with a complete list.
  // https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectsV2.html
  for(const name of ['Delimiter','StartAfter']) {
    const value=scalar(root,name,false);
    assert.ok(value===undefined||value==='','parser_storage_list_unrequested_parameter');
  }
  assert.equal(decodeListed(scalar(root,'Prefix'),encoding==='url'),'migration-staging/full-20261011/'+prefix,'parser_storage_list_prefix');
  assert.equal(size(scalar(root,'MaxKeys')),maxKeys,'parser_storage_list_max_keys');
  const flag=scalar(root,'IsTruncated');assert.ok(['true','false'].includes(flag),'parser_storage_list_truncated');
  const echoed=scalar(root,'ContinuationToken',false);if(echoed!==undefined)assert.equal(echoed,cursor,'parser_storage_list_cursor');
  const objects=root.children.filter(row=>row.name==='Contents').map(node=>{
    fields(node,['Key','ETag','Size','LastModified','StorageClass','Owner','ChecksumAlgorithm','ChecksumType','Type'],'Contents');
    // Ceph documents Type as Normal or Appendable. Accept only the former;
    // absence remains valid for standard S3. This is not a writer/GC proof.
    // https://docs.ceph.com/en/reef/radosgw/s3/bucketops/#object-response-entities
    const objectType=scalar(node,'Type',false);
    assert.ok(objectType===undefined||objectType==='Normal','parser_storage_list_object_type');
    const full=decodeListed(scalar(node,'Key'),encoding==='url');
    assert.ok(full.startsWith('migration-staging/full-20261011/'+prefix),'parser_storage_list_key_prefix');
    const key=full.slice('migration-staging/full-20261011/'.length);scope.key(key);
    return {key,size:size(scalar(node,'Size')),lastModified:modified(scalar(node,'LastModified')),etag:etag(scalar(node,'ETag'))};
  });
  assert.ok(objects.length<=maxKeys&&new Set(objects.map(row=>row.key)).size===objects.length,'parser_storage_list_count');
  const count=scalar(root,'KeyCount',false);if(count!==undefined)assert.equal(size(count),objects.length,'parser_storage_list_count');
  const nextCursor=scalar(root,'NextContinuationToken',false),truncated=flag==='true';
  assert.ok(truncated?typeof nextCursor==='string'&&nextCursor.length>0&&nextCursor.length<=4096&&nextCursor!==cursor
    :nextCursor===undefined,'parser_storage_list_next_cursor');
  return {prefix,objects,truncated,...(truncated?{nextCursor}:{})};
}
