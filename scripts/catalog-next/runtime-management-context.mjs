import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const MANAGEMENT_CONTEXT_PATH='knowledge/management-vehicle-parameters/v1/current.json';
export const MANAGEMENT_CONTEXT_LIMIT=16*1024**2;
export const MANAGEMENT_ARCHIVE_FILE='management-knowledge.json';
const CALCULATION_SOURCE='apps/web/lib/catalog/management-calculation.ts';
const VIEW_SOURCE='apps/web/lib/catalog/management-calculation-view.ts';
const IDENTITY_SOURCE='apps/web/lib/catalog/source-title-identity.ts';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('runtime_management_context_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(value));

/** Preserve the whole cross-market index, including correction history and
 * revision evidence. Only an absent saved object becomes an explicit default. */
export function projectManagementKnowledge(value){
 if(value===undefined)value={version:1,revision:'0',models:{}};
 need(object(value)&&value.version===1&&typeof value.revision==='string'&&object(value.models)
  &&Object.values(value.models).every(rows=>object(rows)&&Object.values(rows).every(object)),'shape');
 need(Buffer.byteLength(JSON.stringify(value))<=MANAGEMENT_CONTEXT_LIMIT,'size');
 return {body:value,effective:value};
}

/** Older runtimes have no separate management calculation helper. When the
 * exact Git tree includes it, its bytes must join the receipt's source pins. */
export async function optionalManagementRuntimeFiles(git,runtimeSha){
 const files=[];
 for(const file of [CALCULATION_SOURCE,VIEW_SOURCE,IDENTITY_SOURCE]){
  const entry=(await git(['ls-tree','-z',runtimeSha,'--',file])).toString();
  if(!entry){if(file===CALCULATION_SOURCE)return [];continue;}
  need(new RegExp('^100644 blob [a-f0-9]{40}\\t'+file.replaceAll('.','\\.')+'\\x00$').test(entry),'runtime_source');
  files.push(file);
 }
 return files;
}

/** A legacy context without this descriptor supplies an explicit empty index.
 * It must not read an unsealed file that happens to exist in the working tree. */
export async function readSealedManagementContext(directory,receipt){
 need(path.isAbsolute(directory)&&path.normalize(directory)===directory&&Array.isArray(receipt?.files),'binding');
 const file='data/'+MANAGEMENT_CONTEXT_PATH,entries=receipt.files.filter(row=>row?.file===file);
 need(entries.length<=1,'binding');
 if(!entries.length)return projectManagementKnowledge().body;
 const entry=entries[0];
 need(Number.isSafeInteger(entry.bytes)&&entry.bytes>0&&entry.bytes<=MANAGEMENT_CONTEXT_LIMIT
  &&/^[a-f0-9]{64}$/.test(entry.sha256??''),'binding');
 const filename=path.join(directory,file),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size===entry.bytes
  &&await fs.realpath(filename)===filename,'file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(bytes.length===entry.bytes&&hash(bytes)===entry.sha256&&before.dev===after.dev&&before.ino===after.ino
  &&before.size===after.size&&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs,'changed');
 let value;
 try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('runtime_management_context_json');}
 return projectManagementKnowledge(value).body;
}

/** Carry the captured bytes into the private archive. An older receipt has no
 * management snapshot: preserve that absence instead of archiving a later file.
 * Compare the completed archive's raw-byte seal as well, so a local change
 * between context verification and archival cannot become a valid generation. */
export async function managementArchiveInputs(context){
 need(Array.isArray(context?.receipt?.files),'archive_binding');
 const entries=context.receipt.files.filter(row=>row?.file==='data/'+MANAGEMENT_CONTEXT_PATH);
 need(entries.length<=1,'archive_binding');
 let expected=null,files={};
 if(entries.length){
  const data=context?.paths?.data;
  need(typeof data==='string'&&path.isAbsolute(data)&&path.normalize(data)===data
   &&path.basename(data)==='data','archive_path');
  const directory=path.dirname(data);
  need(context.paths.directory===undefined||context.paths.directory===directory,'archive_path');
  await readSealedManagementContext(directory,context.receipt);
  expected={bytes:entries[0].bytes,sha256:entries[0].sha256};
  files={[MANAGEMENT_ARCHIVE_FILE]:path.join(data,MANAGEMENT_CONTEXT_PATH)};
 }
 return Object.freeze({files:Object.freeze(files),verify(receipt){
  need(Array.isArray(receipt?.files),'archive_receipt');
  const saved=receipt.files.filter(row=>row?.name===MANAGEMENT_ARCHIVE_FILE);
  need(expected?saved.length===1&&saved[0].bytes===expected.bytes&&saved[0].sha256===expected.sha256
   :saved.length===0,'archive_mismatch');
  return true;
 }});
}
