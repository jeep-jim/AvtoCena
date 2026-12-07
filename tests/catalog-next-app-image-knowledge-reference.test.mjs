import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const hostFile=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
const observationFile=fileURLToPath(new URL('./fixtures/catalog-next-image-reference-observation2.json',import.meta.url));
const observationBytes=fs.readFileSync(observationFile),observation=JSON.parse(observationBytes);
const hash=value=>createHash('sha256').update(value).digest('hex');

// Actual public aggregate from run47734898657/artifact16022933920. It contains
// image digests and allowlisted structural trails only, not private receipts.
test('native observation identifies precisely two Green provenance references without granting cleanup',()=>{
 assert.equal(observationBytes.length,2084);
 assert.equal(hash(observationBytes),'95b87741aad01160858629995ae874adac84f51f6b457ea4f612b05f85f39828');
 assert.equal(observation.completed,true);assert.equal(observation.mode,'retired_predecessor');
 assert.equal(observation.matchingReferences,6);assert.equal(observation.rejectedReferences,2);
 assert.equal(observation.opaqueTrails,0);assert.equal(observation.protectedCurrentOrRollback,false);
 assert.deepEqual(observation.references.filter(row=>!row.allowedByCurrentCleanupRule).map(row=>row.trail),[
  'accepted.value.rollback.proof.hostReceipt.greenBundledKnowledge.imageId',
  'intent.value.previous.value.current.proof.hostReceipt.greenBundledKnowledge.imageId']);
 assert.equal(observation.scope.totalGets,8);
 for(const key of ['writes','hostRequests','sourceRequests'])assert.equal(observation.scope[key],0);
 for(const key of ['dockerReferencesObserved','hostPlanRead','hostPhaseProven','permitsCleanup','permitsLeaseMutation'])
  assert.equal(observation.scope[key],false);
});

// Real receipt/provenance validators, no host/Docker/HTTP/filesystem methods.
// All private receipt fields below are synthetic. C6 runtime/image/Georgia
// generation pins are the public accepted CODE118 pins recorded on 2026-12-07
// in docs/operations/2026-12-07-georgia-code118.json. C6 is now the previously
// accepted runtime for C7; C7 remains outside this dated provenance-only scope.
// This checks only the narrow
// reference predicate; the existing stateful retirement suite tests every
// authority, current/rollback/container/file and before-DELETE fence.
const harness=String.raw`import base64,copy,importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
case=sys.argv[2];ui=case.startswith('georgia_ui_');presentation=case.startswith('georgia_presentation_');georgia=case.startswith('georgia_')
case=case[len('georgia_ui_'):] if ui else case[len('georgia_presentation_'):] if presentation else case[len('georgia_'):] if georgia else case
observed=json.load(open(sys.argv[3]))
def forbidden(*a,**k):raise AssertionError('host or external I/O forbidden')
m.docker=m.health=m.subprocess.run=m.read_outcome=m.reference_plan=forbidden
target={'runtimeSha':m.GREEN_LOCAL_RETAINED,'imageId':m.GREEN_LOCAL_RETAINED_IMAGE}
if not georgia:assert target==observed['target']
knowledge={'version':1,'kind':'green-accepted-bundled-knowledge-v1','runtimeSha':m.GREEN_LOCAL_RETAINED,
 'runtimeTree':m.GREEN_BUNDLED_RUNTIME_TREE,'imageId':m.GREEN_LOCAL_RETAINED_IMAGE,
 'gitInventorySha256':m.GREEN_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
 'files':143,'bytes':143,'verifiedArchiveFiles':157,'verifiedArchiveBytes':157,'archivesRead':6,
 'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True}
reference={'market':'china','runtimeSha':m.GREEN_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'],
 'pricingRuntimeSha':m.GREEN_LOCAL_RETAINED,'imageId':'sha256:'+'2'*64,'generationId':'gen_china_123_1',
 'generationManifestSha256':'b'*64,'receiptSha256':'c'*64,'sourceDescriptorSha256':'d'*64,
 'sourceCursor':123,'sourceObservedAt':'2026-12-01T00:00:00.000Z'}
receipt={'version':1,'kind':'china-host-acceptance-v1','release':reference['runtimeSha'],
 'pricingRuntimeSha':reference['pricingRuntimeSha'],'imageId':reference['imageId'],
 'generationId':reference['generationId'],'generationManifestSha256':reference['generationManifestSha256'],
 'privateGenerationReceiptSha256':reference['receiptSha256'],'sourceDescriptorSha256':reference['sourceDescriptorSha256'],
 'sourceCursor':reference['sourceCursor'],'sourceObservedAt':reference['sourceObservedAt'],'nonce':'e'*32,
 'transition':'code-update','codeScope':m.GREEN_LOCAL_CODE_SCOPE,'acceptancePolicy':m.GREEN_LOCAL_TIMING_POLICY,
 'retainedRuntimeSha':target['runtimeSha'],'retainedImageId':target['imageId'],'greenBundledKnowledge':knowledge,
 'greenTarget':{'generationId':'gen_green_123_1','manifestSha256':'a'*64},'greenRows':524,
 'preservedKoreaTarget':{'generationId':'gen_korea_123_1','manifestSha256':'b'*64},
 'preservedUaeTarget':{'generationId':'gen_uae_123_1','manifestSha256':'c'*64}}
field='greenBundledKnowledge'
if georgia:
 field='georgiaBundledKnowledge'
 target={'runtimeSha':m.GEORGIA_LOCAL_RETAINED,'imageId':m.GEORGIA_LOCAL_RETAINED_IMAGE}
 knowledge.update(kind='georgia-accepted-bundled-knowledge-v1',runtimeSha=m.GEORGIA_BUNDLED_RUNTIME,
  runtimeTree=m.GEORGIA_BUNDLED_RUNTIME_TREE,imageId=target['imageId'],gitInventorySha256=m.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,
  files=250,bytes=250,verifiedArchiveFiles=270,verifiedArchiveBytes=270,archivesRead=7)
 reference['runtimeSha']=receipt['release']=m.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']
 receipt.update(codeScope=m.GEORGIA_LOCAL_CODE_SCOPE,acceptancePolicy=m.GEORGIA_LOCAL_TIMING_POLICY,
  retainedRuntimeSha=target['runtimeSha'],retainedImageId=target['imageId'],
  georgiaBundledKnowledge=knowledge,georgiaTarget={'generationId':'gen_georgia_123_1','manifestSha256':'a'*64},georgiaRows=14600,
  preservedGreenTarget={'generationId':'gen_green_123_1','manifestSha256':'a'*64})
 for key in ('greenBundledKnowledge','greenTarget','greenRows'):receipt.pop(key)
 if presentation:
  reference['runtimeSha']=receipt['release']=m.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['runtimeSha']
  receipt['retainedRuntimeSha']=target['runtimeSha']=m.GEORGIA_PRESENTATION_RETAINED
  receipt['retainedImageId']=knowledge['imageId']=target['imageId']=m.GEORGIA_PRESENTATION_RETAINED_IMAGE
 elif ui:
  assert m.georgia_ui_binding_ready()
  assert m.GEORGIA_UI_EXACT_SOURCE_PROOF['runtimeSha']=='6e493dd3c8ddf86dc44904391ca69cd9454d39c5'
  assert m.GEORGIA_UI_RETAINED=='c57909c8456dfd81ce7175f9e7bf59d4190bf2f3'
  assert m.GEORGIA_UI_RETAINED_IMAGE=='sha256:472e9bb23f67d80fde3f8c97a0919462929124bff5d86d0d0f07693c2400c75b'
  reference['runtimeSha']=receipt['release']=m.GEORGIA_UI_EXACT_SOURCE_PROOF['runtimeSha']
  reference['imageId']=receipt['imageId']='sha256:008d83ce10722a9d23013de15f4ca66906078c83381f9459bf454278a1da8ab5'
  receipt['retainedRuntimeSha']=target['runtimeSha']=m.GEORGIA_UI_RETAINED
  receipt['retainedImageId']=knowledge['imageId']=target['imageId']=m.GEORGIA_UI_RETAINED_IMAGE
  receipt['georgiaTarget']={'generationId':'gen_georgia_47739901226_1','manifestSha256':'0a2847c351b3185b27c319c0f4a1a5257da416236228acb53d13e3db02c6b759'}
if case=='wrong_kind':knowledge['kind']='unknown-knowledge-v1'
elif case=='missing_field':del knowledge['receiptSha256']
elif case=='extra_field':knowledge['newDependency']={'imageId':target['imageId']}
elif case=='bad_knowledge_hash':knowledge['receiptSha256']='not-a-hash'
elif case=='wrong_tree':knowledge['runtimeTree']='f'*40
elif case=='wrong_knowledge_runtime':knowledge['runtimeSha']='f'*40
elif case=='wrong_inventory':knowledge['gitInventorySha256']='f'*64
elif case=='wrong_count':knowledge['verifiedArchiveFiles']-=1
elif case=='wrong_bytes':knowledge['bytes']=knowledge['verifiedArchiveBytes']+1
elif case=='mount_override':knowledge['mountOverridesPresent']=True
elif case=='false_equality':knowledge['filesystemEqualityVerified']=False
elif case=='retained_runtime':receipt['retainedRuntimeSha']='f'*40
elif case=='retained_image':receipt['retainedImageId']='sha256:'+'f'*64
elif case=='target_runtime':target['runtimeSha']='f'*40
elif case=='foreign_known_image':
 receipt['retainedImageId']=knowledge['imageId']=target['imageId']=m.GEORGIA_LOCAL_RETAINED_IMAGE if ui else m.GEORGIA_UI_RETAINED_IMAGE
elif case=='foreign_known_knowledge_only':
 knowledge['imageId']=target['imageId']=m.GEORGIA_LOCAL_RETAINED_IMAGE if ui else m.GEORGIA_UI_RETAINED_IMAGE
elif case=='wrong_family':
 receipt['release']=reference['runtimeSha']='f'*40
 for key in ('transition','codeScope','acceptancePolicy','retainedRuntimeSha','retainedImageId'):receipt.pop(key)
elif case=='wrong_reference':reference['generationManifestSha256']='f'*64
elif case=='unknown_reference':receipt['foreignDependency']={'imageId':target['imageId']}
elif case=='untyped_other_family':receipt['greenBundledKnowledge' if georgia else 'georgiaBundledKnowledge']={'imageId':target['imageId']}
elif case=='unbound_profile':m.GEORGIA_UI_EXACT_SOURCE_PROOF={**m.GEORGIA_UI_EXACT_SOURCE_PROOF,'manifestSha256':'f'*64}
elif case=='future_family':
 reference['runtimeSha']=receipt['release']=m.GEORGIA_FILTER_EXACT_SOURCE_PROOF['runtimeSha']
 reference['imageId']=receipt['imageId']='sha256:'+'7'*64
 receipt['retainedRuntimeSha']=target['runtimeSha']=m.GEORGIA_FILTER_RETAINED
 receipt['retainedImageId']=knowledge['imageId']=target['imageId']=m.GEORGIA_FILTER_RETAINED_IMAGE
def proof(value):
 raw=m.json_bytes(value)
 return {'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':m.sha(raw)}
reference['proof']=proof(receipt)
if case=='future_family':assert m.accepted_reference_receipt(reference)[0]==receipt
if case=='bad_receipt_hash':reference['proof']['hostReceiptSha256']='f'*64
publication={'accepted':{'value':{'rollback':copy.deepcopy(reference)}},
 'intent':{'value':{'previous':{'value':{'current':copy.deepcopy(reference),
 'rollback':{'imageId':target['imageId'],'proof':proof({'imageId':target['imageId']})}}}}}}
if case=='current_reference':publication['accepted']['value']['current']=copy.deepcopy(reference)
if case=='wrong_location':publication['accepted']['value']['extra']=copy.deepcopy(reference)
if case=='second_receipt_bad':
 p=publication['intent']['value']['previous']['value']['current']['proof'];p['hostReceiptSha256']='f'*64
o=object.__new__(m.TerminalAppImageCleanup);o.publication=publication;o.mode='confirmed_rollback' if case=='rollback_mode' else 'retired_predecessor';o.target=target
passed=False;refusal=None
try:o.check_references();passed=True
except m.ReleaseError as error:refusal=str(error)
if case=='valid':
 assert passed,refusal
 trails=['.'.join(path) for path,image in m.app_image_references(publication) if image==target['imageId']]
 assert trails==[row['trail'].replace('greenBundledKnowledge',field) for row in observed['references']],trails
 admitted=[path for path,image in m.app_image_references(publication) if image==target['imageId'] and o.retired_bundled_knowledge_reference(path)]
 assert ['.'.join(path) for path in admitted]==[row['trail'].replace('greenBundledKnowledge',field) for row in observed['references'] if not row['allowedByCurrentCleanupRule']]
 assert m.accepted_reference_receipt(reference)[0]==receipt
else:assert not passed,case
print(json.dumps({'case':sys.argv[2],'passed':True,'hostRequests':0,'writes':0}))
`;

const scenarios=['valid','wrong_kind','missing_field','extra_field','bad_knowledge_hash','wrong_tree','wrong_knowledge_runtime',
 'wrong_inventory','wrong_count','wrong_bytes','mount_override','false_equality','retained_runtime','retained_image',
 'target_runtime','wrong_family','wrong_reference','unknown_reference','untyped_other_family','bad_receipt_hash',
 'current_reference','wrong_location','second_receipt_bad','rollback_mode'];
for(const scenario of [...scenarios,...[...scenarios,'future_family','foreign_known_image','foreign_known_knowledge_only'].flatMap(value=>['georgia_'+value,'georgia_presentation_'+value]),
 ...[...scenarios,'future_family','foreign_known_image','foreign_known_knowledge_only','unbound_profile'].map(value=>'georgia_ui_'+value)]){
 test('terminal typed provenance: '+scenario,()=>{
  const result=spawnSync('python3',['-I','-B','-c',harness,hostFile,scenario,observationFile],{encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr||result.stdout);
  assert.deepEqual(JSON.parse(result.stdout),{case:scenario,passed:true,hostRequests:0,writes:0});
 });
}
