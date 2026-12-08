import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
const bound={skip:!japanDriveBindingReady()};

const host = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
// The separately accepted recommendations source and its retained CODE123 identities; all receipt bytes, nonces and data below
// are synthetic. The real host predicates run with all external I/O forbidden.
// Stateful Docker/current/rollback/file fences remain covered independently by
// catalog-next-app-image-retirement.test.mjs; this suite grants no live authority.
const harness = String.raw`import base64,copy,importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
# Isolate this historical AWD binding from the independent gallery/f0 binding.
# The gallery suite checks that separate exact provenance path and its refusals.
m.GEORGIA_GALLERY_RETAINED_IMAGE=None
case=sys.argv[2]
def forbidden(*a,**k):raise AssertionError('host or external I/O forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=m.reference_plan=forbidden
assert m.georgia_recommendations_binding_ready() and m.japan_drive_binding_ready()
shared='f0dfda7c45d5e42ee3d3656a00c7f45272753b93'
shared_image=m.JAPAN_DRIVE_RETAINED_IMAGE
target={'runtimeSha':'eaf038b01410a29b6f209473ce8eec7b06fd3130',
 'imageId':'sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60'}
assert m.GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha']==shared
assert m.GEORGIA_RECOMMENDATIONS_RETAINED==target['runtimeSha'] and m.GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE==target['imageId']
knowledge={'version':1,'kind':'georgia-accepted-bundled-knowledge-v1','runtimeSha':m.GEORGIA_BUNDLED_RUNTIME,
 'runtimeTree':m.GEORGIA_BUNDLED_RUNTIME_TREE,'imageId':target['imageId'],
 'gitInventorySha256':m.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
 'files':250,'bytes':1000,'verifiedArchiveFiles':270,'verifiedArchiveBytes':2000,'archivesRead':7,
 'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True}
reference={'market':'china','runtimeSha':shared,'pricingRuntimeSha':'64c6338e0db23c8999096bceefbf113c0136fe15',
 'imageId':shared_image,'generationId':'gen_china_123_1','generationManifestSha256':'b'*64,
 'receiptSha256':'c'*64,'sourceDescriptorSha256':'d'*64,'sourceCursor':123,'sourceObservedAt':'2026-12-06T00:00:00.000Z'}
receipt={'version':1,'kind':'china-host-acceptance-v1','release':reference['runtimeSha'],
 'pricingRuntimeSha':reference['pricingRuntimeSha'],'imageId':reference['imageId'],'generationId':reference['generationId'],
 'generationManifestSha256':reference['generationManifestSha256'],'privateGenerationReceiptSha256':reference['receiptSha256'],
 'sourceDescriptorSha256':reference['sourceDescriptorSha256'],'sourceCursor':reference['sourceCursor'],
 'sourceObservedAt':reference['sourceObservedAt'],'nonce':'e'*32,'transition':'code-update',
 'codeScope':m.GEORGIA_LOCAL_CODE_SCOPE,'acceptancePolicy':m.GEORGIA_LOCAL_TIMING_POLICY,
 'retainedRuntimeSha':target['runtimeSha'],'retainedImageId':target['imageId'],'georgiaBundledKnowledge':knowledge,
 'georgiaTarget':{'generationId':'gen_georgia_123_1','manifestSha256':'a'*64},'georgiaRows':14600,
 'preservedKoreaTarget':{'generationId':'gen_korea_123_1','manifestSha256':'b'*64},
 'preservedUaeTarget':{'generationId':'gen_uae_123_1','manifestSha256':'c'*64},
 'preservedGreenTarget':{'generationId':'gen_green_123_1','manifestSha256':'d'*64}}
if case=='unreviewed_shared_image':reference['imageId']=receipt['imageId']='sha256:'+'7'*64
elif case=='future_runtime':reference['runtimeSha']=receipt['release']='f'*40
elif case=='unbound_awd_image':m.JAPAN_DRIVE_RETAINED_IMAGE=None
elif case=='wrong_reference':reference['generationManifestSha256']='f'*64
elif case=='wrong_retained_runtime':receipt['retainedRuntimeSha']='f'*40
elif case=='wrong_retained_image':receipt['retainedImageId']='sha256:'+'f'*64
elif case=='different_target':target['runtimeSha']='f'*40
elif case=='other_accepted_image':knowledge['imageId']=receipt['retainedImageId']=target['imageId']=m.GEORGIA_UI_RETAINED_IMAGE
elif case=='wrong_kind':knowledge['kind']='unknown-v1'
elif case=='wrong_tree':knowledge['runtimeTree']='f'*40
elif case=='wrong_inventory':knowledge['gitInventorySha256']='f'*64
elif case=='wrong_knowledge_runtime':knowledge['runtimeSha']='f'*40
elif case=='missing_hash':del knowledge['receiptSha256']
elif case=='wrong_count':knowledge['verifiedArchiveFiles']-=1
elif case=='wrong_archive_count':knowledge['archivesRead']-=1
elif case=='wrong_bytes':knowledge['verifiedArchiveBytes']=knowledge['bytes']-1
elif case=='mount_override':knowledge['mountOverridesPresent']=True
elif case=='no_equality':knowledge['filesystemEqualityVerified']=False
elif case=='extra_dependency':knowledge['extra']={'imageId':target['imageId']}
elif case=='unknown_dependency':receipt['foreignDependency']={'imageId':target['imageId']}
elif case=='untyped_other_family':receipt['greenBundledKnowledge']={'imageId':target['imageId']}
elif case=='unbound_profile':m.GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF={**m.GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,'manifestSha256':'f'*64}
def proof(value):
 raw=m.json_bytes(value)
 return {'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':m.sha(raw)}
reference['proof']=proof(receipt)
if case=='unreviewed_shared_image':assert m.accepted_reference_receipt(reference)[0]==receipt
if case=='bad_receipt_hash':reference['proof']['hostReceiptSha256']='f'*64
publication={'accepted':{'value':{'rollback':copy.deepcopy(reference)}},
 'intent':{'value':{'previous':{'value':{'current':copy.deepcopy(reference),
 'rollback':{'imageId':target['imageId'],'proof':proof({'imageId':target['imageId']})}}}}}}
if case=='current_reference':publication['accepted']['value']['current']=copy.deepcopy(reference)
elif case=='wrong_location':publication['accepted']['value']['extra']=copy.deepcopy(reference)
elif case=='second_receipt_hash':publication['intent']['value']['previous']['value']['current']['proof']['hostReceiptSha256']='f'*64
o=object.__new__(m.TerminalAppImageCleanup);o.publication=publication;o.target=target
o.mode='confirmed_rollback' if case=='rollback_mode' else 'retired_predecessor'
passed=False
try:o.check_references();passed=True
except m.ReleaseError:pass
if case=='valid':
 assert passed
 trails=[path for path,image in m.app_image_references(publication) if image==target['imageId'] and o.retired_bundled_knowledge_reference(path)]
 assert ['.'.join(path) for path in trails]==[
  'accepted.value.rollback.proof.hostReceipt.georgiaBundledKnowledge.imageId',
  'intent.value.previous.value.current.proof.hostReceipt.georgiaBundledKnowledge.imageId']
 assert m.accepted_reference_receipt(reference)[0]==receipt
else:assert not passed,case
print(json.dumps({'case':case,'passed':True,'hostRequests':0,'writes':0}))
`;

for (const scenario of ['valid', 'unbound_awd_image', 'unreviewed_shared_image', 'future_runtime', 'wrong_reference',
  'wrong_retained_runtime', 'wrong_retained_image', 'different_target', 'other_accepted_image',
  'wrong_kind', 'wrong_tree', 'wrong_inventory', 'wrong_knowledge_runtime', 'missing_hash',
  'wrong_count', 'wrong_archive_count', 'wrong_bytes', 'mount_override', 'no_equality',
  'extra_dependency', 'unknown_dependency', 'untyped_other_family', 'unbound_profile',
  'bad_receipt_hash', 'current_reference', 'wrong_location', 'second_receipt_hash', 'rollback_mode']) {
  test('AWD successor retirement accepts only the authenticated accepted Georgia recommendations provenance: ' + scenario, bound, () => {
    const result = spawnSync('python3', ['-I', '-B', '-c', harness, host, scenario], {encoding: 'utf8', timeout: 15000});
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.deepEqual(JSON.parse(result.stdout), {case: scenario, passed: true, hostRequests: 0, writes: 0});
  });
}
