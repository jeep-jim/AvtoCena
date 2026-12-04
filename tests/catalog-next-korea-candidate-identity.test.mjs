import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const hostFile=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
const driver=String.raw`import copy,importlib.util,json,pathlib,sqlite3,sys,tempfile
from urllib.parse import parse_qs,urlsplit
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
case=sys.argv[2]
def rejected(fn,reason):
 try: fn()
 except m.ReleaseError as error: assert str(error)=='china_host_'+reason,str(error)
 else: raise AssertionError('accepted '+reason)
with tempfile.TemporaryDirectory(prefix='korea-candidate-identity-') as temporary:
 root=pathlib.Path(temporary);root.chmod(0o755);m.KOREA_LOCAL_ROOT=root
 generations=root/'generations';generations.mkdir(mode=0o755)
 directory=generations/'gen_korea_123_1';directory.mkdir(mode=0o755)
 lot='42196907';offer_id=m.sha(('encar_direct:'+lot).encode())[:24]
 offer=dict(id=offer_id,market='korea',sourceId='encar_direct',sourceOfferId=lot,year=2015,
  operational=dict(provider='auto_api_encar'))
 changes={'row_id':dict(id='f'*24),'row_provider':dict(operational=dict(provider='other')),
  'row_source':dict(sourceId='other'),'row_year':dict(year=2014),'row_future_year':dict(year=2027),
  'row_lot':dict(sourceOfferId='99999999'),'row_lot_type':dict(sourceOfferId=42196907),
  'row_size':dict(padding='x'*(4*1024*1024))}
 offer.update(changes.get(case,{}));raw=m.json_bytes(offer).decode()
 filename=directory/'details.sqlite';connection=sqlite3.connect(filename)
 connection.execute('CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT,full_sha256 TEXT)')
 connection.execute('INSERT INTO offers VALUES(?,?,?)',('f'*24 if case=='row_missing' else offer_id,raw,
  'f'*64 if case=='row_checksum' else m.sha(raw.encode())))
 connection.commit();connection.close();filename.chmod(0o400)
 descriptor=dict(name='details.sqlite',bytes=filename.stat().st_size,sha256=m.file_sha(filename))
 if case=='file_checksum': descriptor['sha256']='f'*64
 if case=='file_descriptor': descriptor['name']='../details.sqlite'
 manifest=dict(version=1,kind='korea-local-generation-v1',market='korea',generationId=directory.name,minimumYear=2015,
  source=dict(identity=dict(provider='auto_api_encar',scope=dict(year_from=2015))),files=dict(details=descriptor))
 manifest_file=directory/'GENERATION.json';manifest_file.write_bytes(m.json_bytes(manifest));manifest_file.chmod(0o400)
 target=dict(generationId=directory.name,manifestSha256=m.file_sha(manifest_file))
 pointer=root/'accepted.json'
 def write_pointer(value):
  pointer.write_bytes(m.json_bytes(dict(version=1,kind='korea-local-accepted-v1',market='korea',current=value,rollback=None)))
  pointer.chmod(0o600)
 write_pointer(target)
 original_lstat=pathlib.Path.lstat
 class OwnedStat:
  def __init__(self,value): self.value=value
  def __getattr__(self,name): return 0 if name=='st_uid' else getattr(self.value,name)
 def fixture_lstat(self,*args,**kwargs):
  info=original_lstat(self,*args,**kwargs)
  return OwnedStat(info) if self==root or root in self.parents else info
 pathlib.Path.lstat=fixture_lstat
 try:
  def replace_details():
   replacement=directory/'details.next';replacement.write_bytes(filename.read_bytes());replacement.chmod(0o400);replacement.replace(filename)
  if case=='file_mode': filename.chmod(0o644)
  if case=='file_symlink':
   saved=root/'saved.sqlite';filename.rename(saved);filename.symlink_to(saved)
  if case=='file_changed_during_hash':
   original_hash=m.file_sha
   def swapped_hash(path):
    digest=original_hash(path)
    if path==filename: replace_details()
    return digest
   m.file_sha=swapped_hash
  if case in ('file_changed_after_read','pointer_changed_after_read'):
   changed_target=None
   if case=='pointer_changed_after_read':
    other=generations/'gen_korea_124_1';other.mkdir(mode=0o755)
    other_manifest=other/'GENERATION.json';other_manifest.write_bytes(m.json_bytes(dict(manifest,generationId=other.name)));other_manifest.chmod(0o400)
    changed_target=dict(generationId=other.name,manifestSha256=m.file_sha(other_manifest))
   original_connect=m.sqlite3.connect
   class ChangedOnClose:
    def __init__(self,connection): self.connection=connection
    def __getattr__(self,name): return getattr(self.connection,name)
    def close(self):
     self.connection.close()
     if changed_target: write_pointer(changed_target)
     else: replace_details()
   m.sqlite3.connect=lambda *args,**kwargs:ChangedOnClose(original_connect(*args,**kwargs))
  failures={'row_checksum':'korea_detail_row_checksum','row_missing':'korea_detail_row_checksum','row_size':'korea_detail_row_checksum',
   'row_id':'korea_detail_identity','row_provider':'korea_detail_identity','row_source':'korea_detail_identity','row_year':'korea_detail_identity',
   'row_lot':'korea_candidate_identity','row_lot_type':'korea_candidate_identity',
   'file_checksum':'korea_detail_checksum','file_descriptor':'korea_detail_descriptor','file_mode':'korea_detail_file',
   'file_symlink':'regular_file','file_changed_during_hash':'korea_detail_checksum',
   'file_changed_after_read':'korea_detail_changed','pointer_changed_after_read':'korea_target_changed'}
  if case in failures: rejected(lambda:m.read_korea_candidate_identity(target,offer_id),failures[case])
  elif case in ('identity','row_future_year'):
   before=filename.read_bytes();assert m.read_korea_candidate_identity(target,offer_id)==lot
   assert filename.read_bytes()==before and sorted(path.name for path in directory.iterdir())==['GENERATION.json','details.sqlite']
  else:
   host=m.Host.__new__(m.Host);host.directory=root;host.port=3004;host.verify_candidate=lambda:None;host.functional_passed=False
   host.plan=dict(runtimeSha='a'*40,generationManifestSha256='b'*64,koreaTarget=target)
   m.korea_observed_timing=lambda plan:True
   cases=[dict(name=str(index),path='/api/catalog/search?market=china&page='+str(index+1),total=1,
    ids=['china-'+str(index)],totalRub=[1000000]) for index in range(8)]
   (root/'acceptance.json').write_bytes(m.json_bytes(dict(version=1,runtimeSha=host.plan['runtimeSha'],
    generationManifestSha256=host.plan['generationManifestSha256'],cases=cases)))
   china={item['path']:dict(ok=True,total=1,items=[dict(id=item['ids'][0],totalRub=1000000)]) for item in cases}
   projection=dict(id=offer_id,market='korea',paidEncar=True,year=2015,
    preparedKoreaSelection=dict(generationId=target['generationId'],city='Новокузнецк'))
   assert 'sourceOfferId' not in projection
   requests=[];report_kinds=[]
   class Response:
    status=200
    def __init__(self,value,headers): self.value=value;self.headers=headers
    def read(self,maximum):
     raw=m.json_bytes(self.value);assert len(raw)<=maximum;return raw
    def getheader(self,name): return self.headers.get(name)
   class Connection:
    def __init__(self,address,port,timeout): assert address=='127.0.0.1' and port==host.port
    def request(self,method,route,headers):
     assert method=='GET' and headers['Host']=='avtocena.com';self.route=route;requests.append(route)
    def getresponse(self):
     if self.route in china: return Response(china[self.route],{})
     route=urlsplit(self.route);query=parse_qs(route.query)
     headers={'x-avtocena-korea-generation':target['generationId'],'x-avtocena-korea-manifest':target['manifestSha256']}
     if route.path=='/api/catalog/search':
      assert query==dict(market=['korea'],city=['Новокузнецк'],page=['1'],pageSize=['24'])
      return Response(dict(ok=True,total=1,generationId=target['generationId'],preparedKorea=target,items=[projection]),headers)
     assert route.path=='/api/catalog/korea-report'
     kind=query.get('kind',[None])[0];assert kind in ('history','inspection')
     assert query==dict(id=[offer_id],lot=[lot],kind=[kind],preparedCut=[target['generationId']])
     report_kinds.append(kind)
     value=dict(version=3,provider='auto_api_encar',offerId=offer_id,lot=lot,kind=kind)
     if kind=='inspection':
      if case=='report_lot': value['lot']='99999999'
      if case=='report_id': value['offerId']='f'*24
      if case=='report_generation': headers['x-avtocena-korea-generation']='gen_korea_999_1'
      if case=='report_manifest': headers['x-avtocena-korea-manifest']='f'*64
      if case=='report_missing_headers': headers={}
     return Response(value,headers)
    def close(self): pass
   m.http.client.HTTPConnection=Connection
   if case=='functional':
    result=host.functional();assert result['functionalPassed'] and host.functional_passed
    assert result['korea']==dict(target,catalogPassed=True,historyPassed=True,inspectionPassed=True)
   else:
    assert case in ('report_lot','report_id','report_generation','report_manifest','report_missing_headers')
    rejected(host.functional,'korea_candidate_report' if case in ('report_lot','report_id') else 'korea_response_generation')
    assert not host.functional_passed
   assert report_kinds==['history','inspection'] and len(requests)==11
 finally: pathlib.Path.lstat=original_lstat
print('PASS')`;

for(const [scenario,label] of [
  ['identity','reads one authenticated saved detail without changing files'],
  ['row_future_year','keeps the reader minimum-year contract'],
  ['row_checksum','rejects an invalid saved row checksum'],
  ['row_missing','rejects a missing selected detail'],
  ['row_size','rejects oversized detail JSON before decoding'],
  ['row_id','rejects a detail for another selected ID'],
  ['row_provider','rejects a foreign provider'],
  ['row_source','rejects a foreign source'],
  ['row_year','rejects a pre-2015 detail'],
  ['row_lot','rejects a lot that does not hash to the selected ID'],
  ['row_lot_type','rejects a non-string lot'],
  ['file_checksum','rejects a database outside the manifest checksum'],
  ['file_descriptor','rejects an alternate database path'],
  ['file_mode','rejects a writable database'],
  ['file_symlink','rejects a database symlink'],
  ['file_changed_during_hash','rejects replacement between the database hash and point lookup'],
  ['file_changed_after_read','rejects replacement during the point lookup'],
  ['pointer_changed_after_read','rejects an accepted pointer change during the point lookup'],
  ['functional','accepts LIST without sourceOfferId and reads both generation-pinned reports'],
  ['report_lot','rejects a report with a different saved lot'],
  ['report_id','rejects a report for a different selected ID'],
  ['report_generation','rejects a report from another generation'],
  ['report_manifest','rejects a report from another manifest'],
  ['report_missing_headers','rejects a report without generation headers'],
])test('Korea candidate identity '+label,()=>{
  const result=spawnSync('python3',['-B','-c',driver,hostFile,scenario],{encoding:'utf8',timeout:30000,maxBuffer:1024**2});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
