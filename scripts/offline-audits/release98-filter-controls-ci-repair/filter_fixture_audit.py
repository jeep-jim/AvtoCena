"""Independent, offline validator for the additional exact-runtime filter-persistence artifact.

The original sealed selection fixture contract remains a separate requirement.
This module has no network client, production actions or acceptance writer.
"""
import hashlib,json,pathlib,subprocess
from PIL import Image

RUNTIME='f976a09b26befacb35c47ea2b2c23a43bed4b129'
RUNTIME_TREE='ea1afe54a5e83929726b76ca3e37452ee75da9ff'
ARTIFACT_NAME='catalog-filter-persistence-fixtures'
ARTIFACT_PREFIX='china-serving-runtime-'+RUNTIME+'/artifacts/catalog-filter-persistence'
SOURCE_HASHES={
 'apps/web/app/(public)/layout.tsx':'ec62ffc260c02b0ece7319c054df89d0db56e509927117e632424901101c72e3',
 'apps/web/components/catalog/CatalogFilterDisclosure.tsx':'585c4bc9a86f2e284b6b90f2bc79f16e9ae11b54ca4a40b43591cab4f7e7cbeb',
 'apps/web/components/catalog/CatalogFilters.tsx':'c38c0880ab8643662babe19e0c0df1b2021c2b6daff4e52593b7d8fb9fadafcd',
 'apps/web/components/layout/OverlayBackHistory.tsx':'bf5f32504b5b739c291fe0d466d3d73e25d465de2b66bb515b9835ca2d7ebdd9',
 'tests/browser/catalog-filter-persistence-fixture.tsx':'82061977bed37e6f60b1577f80261672db2456a81032a0602eb07eae46befc73',
 'tests/browser/catalog-filter-persistence.mjs':'0a6d01c65b611723eb0a2cc37c4b9e09266ce11155afac754b6927f55274aca7',
}
COMMON_CHECKS=['market-change-keeps-panel','second-parameter-keeps-values-results-city',
 'same-query-results-refresh-keeps-panel','streamed-replacement-gap-preserves-disclosure-history']
MOBILE_CHECKS=['nested-model-gap-retains-outer-step-and-explicit-back','explicit-close-reopen-back-and-scroll',
 'back-during-streamed-gap-remains-closed','explicit-close-wins-late-response']
CONTEXT_CHECK='fresh-page-and-dealer-context-start-closed'
CASES=((390,False),(390,True),(1440,False),(1440,True))
PNG_NAMES={str(width)+'-'+('dealer' if dealer else 'public')+'-open.png':(width,900) for width,dealer in CASES}
FILE_NAMES=set(PNG_NAMES)|{'results.json'}

class FilterRejected(Exception):pass
def need(value,code):
 if not value:raise FilterRejected('filter_'+code)
def digest(raw):return hashlib.sha256(raw).hexdigest()
def strict_json(raw):
 def pairs(rows):
  result={}
  for key,value in rows:
   need(key not in result,'duplicate_json_key');result[key]=value
  return result
 def constant(_):raise FilterRejected('filter_json_constant')
 try:return json.loads(raw,object_pairs_hook=pairs,parse_constant=constant)
 except (ValueError,UnicodeError):raise FilterRejected('filter_invalid_json')

def verify_runtime_sources(repo):
 for name,expected in SOURCE_HASHES.items():
  args=['git','--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',str(repo)]
  mode=subprocess.run(args+['ls-tree','-z',RUNTIME,'--',':(literal)'+name],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
  need(mode.returncode==0 and mode.stdout.startswith(b'100644 blob ') and mode.stdout.endswith(('\t'+name+'\0').encode())
   and mode.stdout.count(b'\0')==1,'source_mode')
  blob=subprocess.run(args+['show',RUNTIME+':'+name],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
  need(blob.returncode==0 and digest(blob.stdout)==expected,'source_git_bytes')
 return {'sourceSha':RUNTIME,'sourceFiles':len(SOURCE_HASHES),'sourceHashes':dict(SOURCE_HASHES)}

def validate_report(report):
 need(type(report) is dict and set(report)=={'mode','sourceSha','sourceHashes','baselineCatalogFiltersSha256',
  'passed','cases','pageErrors','externalRequests'},'report_schema')
 need(report['mode']=='offline-fixture' and report['passed'] is True,'report_result')
 need(report['sourceSha']==RUNTIME and type(report['sourceHashes']) is dict and report['sourceHashes']==SOURCE_HASHES,'source_binding')
 need(report['baselineCatalogFiltersSha256'] is None,'baseline_not_allowed')
 need(type(report['pageErrors']) is list and report['pageErrors']==[],'page_errors')
 need(type(report['externalRequests']) is list and report['externalRequests']==[],'external_requests')
 need(type(report['cases']) is list and len(report['cases'])==4,'case_count')
 total=0
 for row,(width,dealer) in zip(report['cases'],CASES):
  need(type(row) is dict and set(row)=={'width','dealer','checks','apiRequestCount','passed'},'case_schema')
  need(type(row['width']) is int and row['width']==width and row['dealer'] is dealer and row['passed'] is True,'case_identity_result')
  expected=COMMON_CHECKS+(MOBILE_CHECKS if width==390 else ['desktop-sidebar-and-scroll-preserved'])+[CONTEXT_CHECK]
  need(type(row['checks']) is list and row['checks']==expected,'case_checks')
  need(type(row['apiRequestCount']) is int and 0<=row['apiRequestCount']<=9007199254740991,'local_api_count')
  total+=len(row['checks'])
 need(total==30,'check_count')
 return {'cases':4,'checks':total,'sourceFiles':6,'pageErrors':0,'externalRequests':0,
  'localFixtureApiRequests':[row['apiRequestCount'] for row in report['cases']]}

def regular_files(root):
 root=pathlib.Path(root);need(root.is_dir() and not root.is_symlink(),'root')
 result=[]
 for path in root.rglob('*'):
  need(not path.is_symlink(),'symlink')
  if path.is_dir():continue
  need(path.is_file(),'regular_file');result.append(path)
 return result

def verify_filter_directory(directory):
 """Validate one exact five-file directory; also used on historical diagnostics."""
 root=pathlib.Path(directory);files=regular_files(root)
 need({str(path.relative_to(root)) for path in files}==FILE_NAMES,'file_matrix')
 data=(root/'results.json').read_bytes();need(0<len(data)<=128*1024,'report_size')
 counts=validate_report(strict_json(data));screens=[]
 for name,(width,height) in sorted(PNG_NAMES.items()):
  path=root/name;raw=path.read_bytes();need(0<len(raw)<=8*1024*1024,'png_size')
  try:
   with Image.open(path) as im:
    need(im.format=='PNG' and im.size==(width,height),'png_dimensions');im.verify()
   with Image.open(path) as im:
    im.load();need(im.format=='PNG' and im.size==(width,height),'png_decode_dimensions')
  except FilterRejected:raise
  except Exception:raise FilterRejected('filter_png_decode')
  screens.append({'name':name,'width':width,'height':height,'bytes':len(raw),'sha256':digest(raw)})
 return {'version':1,'kind':'catalog-filter-persistence-offline-proof-v1','passed':True,
  'runtimeSha':RUNTIME,'runtimeTree':RUNTIME_TREE,'sourceHashes':dict(SOURCE_HASHES),**counts,
  'reportSha256':digest(data),'fullyDecodedPngs':4,'screenshots':screens}

def verify_filter_fixture(extracted_root):
 """Require the complete uploaded artifact to contain exactly its five files."""
 root=pathlib.Path(extracted_root);files=regular_files(root)
 expected={ARTIFACT_PREFIX+'/'+name for name in FILE_NAMES}
 need({path.relative_to(root).as_posix() for path in files}==expected,'archive_file_matrix')
 return verify_filter_directory(root/ARTIFACT_PREFIX)
