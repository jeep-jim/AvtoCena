import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {planGeorgiaGalleryReuse,RETAINED_GALLERY_READ_FILES,RETAINED_GALLERY_REPAIR_READ_FILES} from './georgia-retained-gallery.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const env=process.env, model=parserMarketStateModel('georgia');
const check=ok=>{if(!ok)throw Error('inspection_refused');};
function verify(){
 check(env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-reuse.yml@refs/heads/main'
  &&env.GITHUB_JOB==='inspect'&&env.GITHUB_EVENT_NAME==='push');
 return verifyReadonlyInvocation({root,env,markerPath:'.github/market-runs/georgia-reuse-readonly.json',operation:'inspect-georgia-reuse'});
}
async function inspect(){
 const invocation=verify();
 const storage=createParserMarketRegStorage({market:'georgia',environment:env});
 check((await storage.assertPrivateBucket()).verified);
 const state=model.createState({storage:{read:key=>{check(key===model.keys.accepted);return storage.read(key);},write:()=>{throw Error('inspection_refused');}}});
 const observed=await state.read('accepted');
 check(observed.found);
 const reference=model.validateReference(observed.value.current);
 check(reference.generationId==='gen_georgia_51312777543_1');
 const prefix=model.generationRoot(reference);
 const read=files=>(key,options)=>{
  check(key===prefix+'complete.json'||files.some(file=>key.startsWith(prefix+'files/'+file+'/')));
  return storage.read(key,options);
 };
 const previous={reference,storage:{market:'georgia',assertPrivateBucket:()=>storage.assertPrivateBucket(),
  read:read(RETAINED_GALLERY_READ_FILES),readGalleryRepair:read(RETAINED_GALLERY_REPAIR_READ_FILES)}};
 const directory=await fs.mkdtemp(path.join(await fs.realpath(env.RUNNER_TEMP),'verify-gallery-'));
 try{
  // Exercise the accepted archive verifier without collecting new listings.
  await planGeorgiaGalleryReuse({previous,owner:{runId:env.GITHUB_RUN_ID,attempt:'1',revision:invocation.sourceSha},
   directory:path.join(directory,'archive'),snapshot:{items:[]},assertAuthority:async()=>reference.generationId==='gen_georgia_51312777543_1'&&env.GITHUB_SHA===invocation.sourceSha});
  check(model.digest((await state.read('accepted')).value)===model.digest(observed.value));
  verify();
  console.log('georgia_archive_verified');
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
try{
 if(process.argv[2]==='--verify')verify();
 else{check(process.argv[2]==='--inspect');await inspect();}
}catch(error){
 const allowed=new Set([
  "georgia_retained_gallery_authority",
  "georgia_retained_gallery_base64",
  "georgia_retained_gallery_current_identity",
  "georgia_retained_gallery_directory",
  "georgia_retained_gallery_duplicate_current",
  "georgia_retained_gallery_duplicate_gallery",
  "georgia_retained_gallery_field_binding",
  "georgia_retained_gallery_field_detail_drive",
  "georgia_retained_gallery_field_detail_power",
  "georgia_retained_gallery_field_detail_schema",
  "georgia_retained_gallery_field_details",
  "georgia_retained_gallery_field_evidence_binding",
  "georgia_retained_gallery_field_file_changed",
  "georgia_retained_gallery_field_gallery_binding",
  "georgia_retained_gallery_field_inherited_binding",
  "georgia_retained_gallery_field_parent_binding",
  "georgia_retained_gallery_field_price_binding",
  "georgia_retained_gallery_field_records",
  "georgia_retained_gallery_field_row_binding",
  "georgia_retained_gallery_field_source_binding",
  "georgia_retained_gallery_file_changed",
  "georgia_retained_gallery_file_pin",
  "georgia_retained_gallery_file_type",
  "georgia_retained_gallery_gallery_archive",
  "georgia_retained_gallery_gallery_authority",
  "georgia_retained_gallery_gallery_count",
  "georgia_retained_gallery_gallery_field_parent",
  "georgia_retained_gallery_gallery_missing",
  "georgia_retained_gallery_gallery_pin",
  "georgia_retained_gallery_gallery_records",
  "georgia_retained_gallery_manifest_binding",
  "georgia_retained_gallery_manifest_file",
  "georgia_retained_gallery_missing_presentation_binding",
  "georgia_retained_gallery_normalized_binding",
  "georgia_retained_gallery_old_identity",
  "georgia_retained_gallery_origin",
  "georgia_retained_gallery_photo_file_changed",
  "georgia_retained_gallery_photo_identity",
  "georgia_retained_gallery_presentation_binding",
  "georgia_retained_gallery_proof_authority",
  "georgia_retained_gallery_raw_hash",
  "georgia_retained_gallery_raw_line",
  "georgia_retained_gallery_raw_line_terminator",
  "georgia_retained_gallery_raw_position",
  "georgia_retained_gallery_raw_shape",
  "georgia_retained_gallery_read_scope",
  "georgia_retained_gallery_receipt_changed",
  "georgia_retained_gallery_record_binding",
  "georgia_retained_gallery_reference",
  "georgia_retained_gallery_refusal_authority",
  "georgia_retained_gallery_refusal_count",
  "georgia_retained_gallery_refusal_file",
  "georgia_retained_gallery_repair_file_changed",
  "georgia_retained_gallery_retained_binding",
  "georgia_retained_gallery_retained_missing",
  "georgia_retained_gallery_retained_record",
  "georgia_retained_gallery_rows",
  "georgia_retained_gallery_snapshot_changed",
  "georgia_retained_gallery_unverified_gallery_regression",
  "georgia_retained_gallery_unverified_gallery_regression_new_cover",
  "georgia_retained_gallery_unverified_gallery_regression_old_cover",
  "georgia_retained_gallery_unverified_gallery_regression_source",
  "georgia_retained_gallery_v2_authority",
  "georgia_retained_gallery_v2_gallery_pin",
  "georgia_retained_gallery_v2_origin",
  "georgia_retained_gallery_v2_parser",
  "georgia_retained_gallery_v2_selection"
]);
 console.log(allowed.has(error?.message)?error.message:'georgia_archive_inspection_failed');
 process.exitCode=1;
}
