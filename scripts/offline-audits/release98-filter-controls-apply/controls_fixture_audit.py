"""Independent offline validation of the exact eight-source filter-controls fixture.

Only the bounded synthetic fixture is proved: no RSC, supplier or physical-phone claim.
The original sealed and disclosure-persistence archives remain separately required.
"""
import hashlib,json,math,pathlib,subprocess
from PIL import Image

RUNTIME='e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
RUNTIME_TREE='105a853720cf186816b3a8704401cbd1390734a2'
ARTIFACT_NAME='catalog-filter-controls-fixtures'
ARTIFACT_PREFIX='china-serving-runtime-'+RUNTIME+'/artifacts/catalog-filter-controls'
SOURCE_HASHES={
 'apps/web/components/catalog/CatalogFilterUiEnhancer.tsx':'4cf4f590d4eff8aaccba34625a6aa23ceaed10c3c13e106da1b8339c35883f54',
 'apps/web/components/catalog/CatalogFilters.tsx':'c38c0880ab8643662babe19e0c0df1b2021c2b6daff4e52593b7d8fb9fadafcd',
 'apps/web/components/catalog/VehicleModelSearch.tsx':'ae143501a90ba7c21fc93d4be779226c1faf55e7c2b80b090b95ffde7ec3a9a9',
 'apps/web/components/catalog/catalog-sidebar.css':'1eb08897cb20b14777026a41155378426e15a766244d559672b2b583b0d45d2e',
 'tests/browser/catalog-filter-controls-fixture.tsx':'886d7ee122d7864a5e9094cf3c0d4f87d3a24ddf53f4324bb3178fb96242879f',
 'tests/browser/catalog-filter-controls.mjs':'5b68bd4f0d8c2c991ce25f1f95661cca235b4f7bf91ee0252c15926d2d23a017',
 'tests/browser/model-search-controls.mjs':'8c090e00d4baa5ea6f2bff1129c622a075d1b3752f5185b61d8c0b0d61edc7e5',
 'tests/browser/model-suggestions.mjs':'cd646e6b835283517e3df45b4b6753f0572842c949b3f6982f5e4789ea71ff8d',
}
CHECKS=['market-before-make','power-below-engine','picker-geometry','model-options-scroll-and-apply-visible',
 'collapse-discards-typed-query','collapse-reopens-with-accepted-models','apply-commits-typed-selection',
 'checkbox-selection-remains-immediate','power-filter-preserves-other-values','panel-values-results-and-context',
 'explicit-close-and-scroll']
LIMITATIONS=['Synthetic navigation and saved fixture data; not Next/RSC or supplier evidence.',
 'Chromium viewports; no physical phone or software keyboard claim.',
 'The collapse action discards unsubmitted typed text; checkbox selections already applied remain selected.']
CASES=((390,False),(390,True),(1440,False),(1440,True))
PNG_NAMES={str(w)+'-'+('dealer' if d else 'public')+'.png':(w,900) for w,d in CASES}
FILE_NAMES=set(PNG_NAMES)|{'results.json'}
class ControlsRejected(Exception):pass
def need(v,code):
 if not v:raise ControlsRejected('controls_'+code)
def digest(b):return hashlib.sha256(b).hexdigest()
def keys(v,expected):return type(v) is dict and set(v)==set(expected)
def finite(v):return type(v) in (int,float) and math.isfinite(v) and abs(v)<1e6
def count(v):return type(v) is int and 0<=v<=200
def strict_json(data):
 def pairs(rows):
  out={}
  for k,v in rows:need(k not in out,'duplicate_json_key');out[k]=v
  return out
 def constant(_):raise ControlsRejected('controls_json_constant')
 try:return json.loads(data,object_pairs_hook=pairs,parse_constant=constant)
 except (ValueError,UnicodeError):raise ControlsRejected('controls_invalid_json')
def verify_runtime_sources(repo):
 for name,expected in SOURCE_HASHES.items():
  prefix=['git','--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',str(repo)]
  mode=subprocess.run(prefix+['ls-tree','-z',RUNTIME,'--',':(literal)'+name],capture_output=True,timeout=45)
  need(mode.returncode==0 and mode.stdout.startswith(b'100644 blob ') and mode.stdout.endswith(('\t'+name+'\0').encode()) and mode.stdout.count(b'\0')==1,'source_mode')
  blob=subprocess.run(prefix+['show',RUNTIME+':'+name],capture_output=True,timeout=45)
  need(blob.returncode==0 and digest(blob.stdout)==expected,'source_git_bytes')
 return {'sourceSha':RUNTIME,'sourceFiles':8,'sourceHashes':dict(SOURCE_HASHES)}
def validate_facts(row):
 mobile=row['width']==390;f=row['facts']
 need(keys(f,['layout','scroll','picker','optionScroll','cancel','reopened','applied','immediateSelection','finalValues','explicitClose']+([] if mobile else ['brand'])),'facts_schema')
 l=f['layout'];need(keys(l,['marketBeforeMake','makeBeforeModel','marketBottom','makeTop','makeBottom','modelTop','primaryColumnCount','powerAfterEngine','engineBottom','powerTop','sameEngineColumn']),'layout_schema')
 need(all(finite(l[k]) for k in ['marketBottom','makeTop','makeBottom','modelTop','engineBottom','powerTop'])
  and l['marketBeforeMake'] is True and l['makeBeforeModel'] is True and type(l['primaryColumnCount']) is int and l['primaryColumnCount']==1
  and l['marketBottom']<=l['makeTop'] and l['makeBottom']<=l['modelTop'] and l['powerAfterEngine'] is True
  and l['sameEngineColumn'] is True and 0<=l['powerTop']-l['engineBottom']<=16,'layout')
 need(keys(f['scroll'],['before']) and finite(f['scroll']['before']) and abs(f['scroll']['before']-900)<3,'initial_scroll')
 p=f['picker'];need(keys(p,['top','bottom','height','viewportHeight','maxHeight','availableBelow','up','optionsMaxHeight','optionsClientHeight','optionsScrollHeight','optionsTop','optionsBottom','applyTop','applyBottom','applyVisible']),'picker_schema')
 need(all(finite(p[k]) for k in ['top','bottom','height','viewportHeight','optionsClientHeight','optionsScrollHeight','optionsTop','optionsBottom','applyTop','applyBottom'])
  and (p['maxHeight'] is None or finite(p['maxHeight'])) and type(p['up']) is bool and p['viewportHeight']==900
  and p['top']>=0 and p['bottom']<=901 and p['height']>0 and abs(p['bottom']-p['top']-p['height'])<1
  and p['optionsClientHeight']>0 and p['optionsScrollHeight']>p['optionsClientHeight']+50 and p['applyVisible'] is True
  and p['applyTop']>=p['top'] and p['applyBottom']<=p['bottom']+1 and p['applyBottom']<=901
  and type(p['optionsMaxHeight']) is str and 0<len(p['optionsMaxHeight'])<=100,'picker_geometry')
 if mobile:need(p['availableBelow'] is None,'mobile_geometry')
 else:
  b=f['brand'];need(keys(b,['maxHeight','availableBelow','up']) and finite(b['maxHeight']) and finite(b['availableBelow']) and b['up'] is False and abs(b['maxHeight']-b['availableBelow'])<2,'brand_geometry')
  need(finite(p['availableBelow']) and p['availableBelow']>400 and finite(p['maxHeight']) and p['up'] is False and p['optionsMaxHeight']=='none' and abs(p['maxHeight']-p['availableBelow'])<2 and abs(p['height']-p['availableBelow'])<3,'desktop_geometry')
 s=f['optionScroll'];need(keys(s,['after','applyVisible']) and finite(s['after']) and s['after']>0 and s['applyVisible'] is True,'options_scroll')
 c=f['cancel'];need(keys(c,['beforeModel','afterModel','navigationsBefore','navigationsAfter','urlUnchanged','resultUnchanged','pickerClosed','inputBlurred','typedDraftApplied'])
  and c['beforeModel']==c['afterModel']=='X3' and count(c['navigationsBefore']) and count(c['navigationsAfter']) and c['navigationsBefore']==c['navigationsAfter']
  and all(c[k] is True for k in ['urlUnchanged','resultUnchanged','pickerClosed','inputBlurred']) and c['typedDraftApplied'] is False,'cancel')
 r=f['reopened'];need(keys(r,['model','query','acceptedSelected','draftAbsent']) and r['model']=='X3' and r['query']==('' if mobile else 'X3') and r['acceptedSelected']=='true' and r['draftAbsent'] is True,'reopened')
 applied='X3|X5' if mobile else 'X5';selected=applied+'|X7'
 v=f['applied'];need(keys(v,['typed','expectedModel','model','urlModel','panelVisible']) and v['typed']=='X5' and v['expectedModel']==v['model']==v['urlModel']==applied and v['panelVisible'] is True,'apply')
 i=f['immediateSelection'];need(keys(i,['modelBeforeCollapse','urlModelBeforeCollapse','pickerStillOpen','selectedPressed','modelAfterCollapse']) and i['modelBeforeCollapse']==i['urlModelBeforeCollapse']==i['modelAfterCollapse']==selected and i['pickerStillOpen'] is True and i['selectedPressed']=='true','immediate_selection')
 v=f['finalValues'];need(keys(v,['market','make','model','engineTo','powerTo','city','pathname','dealerContext','resultModel','cardTitles','panelVisible'])
  and v['market']=='japan' and v['make']=='BMW' and v['model']==v['resultModel']==selected and v['engineTo']=='1498' and v['powerTo']=='160' and v['city']=='Новокузнецк'
  and v['pathname']==('/dealers/fixture' if row['dealer'] else '/cars/japan/BMW') and v['dealerContext']==('fixture' if row['dealer'] else None)
  and type(v['cardTitles']) is list and v['cardTitles']==['BMW '+x for x in selected.split('|')] and v['panelVisible'] is True,'values_context')
 e=f['explicitClose'];need(keys(e,['kind','closed','before','after','delta','reopenedValuesPreserved','bodyUnlockedAfterClose'])
  and e['kind']==('outer-mobile-sheet' if mobile else 'model-picker-desktop') and e['closed'] is True and all(finite(e[k]) for k in ['before','after','delta'])
  and e['before']==(900 if mobile else f['scroll']['before']) and abs(e['after']-e['before'])==e['delta'] and e['delta']<3
  and e['reopenedValuesPreserved'] is True and e['bodyUnlockedAfterClose'] is True,'close_scroll')
def validate_report(r):
 need(keys(r,['schemaVersion','kind','mode','sourceSha','sourceHashes','buildOnly','passed','cases','pageErrors','externalRequests','limitations']),'report_schema')
 need(type(r['schemaVersion']) is int and r['schemaVersion']==1 and r['kind']=='catalog-filter-controls-v1' and r['mode']=='offline-fixture' and r['buildOnly'] is False and r['passed'] is True,'report_identity')
 need(r['sourceSha']==RUNTIME and type(r['sourceHashes']) is dict and r['sourceHashes']==SOURCE_HASHES,'source_binding')
 need(r['pageErrors']==[] and type(r['pageErrors']) is list and r['externalRequests']==[] and type(r['externalRequests']) is list,'page_or_external_errors')
 need(r['limitations']==LIMITATIONS,'limitations')
 need(type(r['cases']) is list and len(r['cases'])==4,'case_count')
 for row,(width,dealer) in zip(r['cases'],CASES):
  need(keys(row,['width','height','dealer','passed','checks','screenshot','screenshotPhase','facts','apiRequestCount']),'case_schema')
  need(type(row['width']) is int and row['width']==width and type(row['height']) is int and row['height']==900 and row['dealer'] is dealer and row['passed'] is True and count(row['apiRequestCount']),'case_identity')
  need(row['checks']==CHECKS and row['screenshot']==str(width)+'-'+('dealer' if dealer else 'public')+'.png' and row['screenshotPhase']=='model-picker','case_checks_screenshot')
  validate_facts(row)
 return {'cases':4,'checks':44,'sourceFiles':8,'pageErrors':0,'externalRequests':0,'localFixtureApiRequests':[r['apiRequestCount'] for r in r['cases']]}
def regular_files(root):
 root=pathlib.Path(root);need(root.is_dir() and not root.is_symlink(),'root');files=[]
 for p in root.rglob('*'):
  need(not p.is_symlink(),'symlink')
  if p.is_dir():continue
  need(p.is_file(),'regular_file');files.append(p)
 return files
def verify_controls_directory(directory):
 root=pathlib.Path(directory);need({p.relative_to(root).as_posix() for p in regular_files(root)}==FILE_NAMES,'file_matrix')
 data=(root/'results.json').read_bytes();need(0<len(data)<=256*1024,'report_size');proof=validate_report(strict_json(data));screens=[]
 for name,(width,height) in sorted(PNG_NAMES.items()):
  path=root/name;data_png=path.read_bytes();need(0<len(data_png)<=8*1024*1024,'png_size')
  try:
   with Image.open(path) as im:need(im.format=='PNG' and im.size==(width,height),'png_dimensions');im.verify()
   with Image.open(path) as im:im.load();need(im.format=='PNG' and im.size==(width,height),'png_decode_dimensions')
  except ControlsRejected:raise
  except Exception:raise ControlsRejected('controls_png_decode')
  screens.append({'name':name,'width':width,'height':height,'bytes':len(data_png),'sha256':digest(data_png)})
 return {'version':1,'kind':'catalog-filter-controls-offline-proof-v1','passed':True,'runtimeSha':RUNTIME,'runtimeTree':RUNTIME_TREE,'sourceHashes':dict(SOURCE_HASHES),**proof,'reportSha256':digest(data),'fullyDecodedPngs':4,'screenshots':screens,'limitations':list(LIMITATIONS)}
def verify_controls_fixture(extracted_root):
 root=pathlib.Path(extracted_root)
 need({p.relative_to(root).as_posix() for p in regular_files(root)}=={ARTIFACT_PREFIX+'/'+name for name in FILE_NAMES},'archive_file_matrix')
 return verify_controls_directory(root/ARTIFACT_PREFIX)
