#!/usr/bin/env python3
"""Narrow synthetic probes for the new pre-CI binding and controls artifact only."""
import argparse,copy,json,pathlib,tempfile
from PIL import Image
import controls_fixture_audit as v
import criteria_binding as c

def report():
 r={'schemaVersion':1,'kind':'catalog-filter-controls-v1','mode':'offline-fixture','sourceSha':v.RUNTIME,'sourceHashes':dict(v.SOURCE_HASHES),'buildOnly':False,'passed':True,'cases':[],'pageErrors':[],'externalRequests':[],'limitations':list(v.LIMITATIONS)}
 for width,dealer in v.CASES:
  mobile=width==390;applied='X3|X5' if mobile else 'X5';selected=applied+'|X7'
  f={'layout':{'marketBeforeMake':True,'makeBeforeModel':True,'marketBottom':180,'makeTop':190,'makeBottom':240,'modelTop':250,'primaryColumnCount':1,'powerAfterEngine':True,'engineBottom':1000,'powerTop':1010,'sameEngineColumn':True},
   'scroll':{'before':900},'picker':{'top':100,'bottom':700,'height':600,'viewportHeight':900,'maxHeight':600,'availableBelow':None if mobile else 600,'up':False,'optionsMaxHeight':'180px' if mobile else 'none','optionsClientHeight':400,'optionsScrollHeight':2400,'optionsTop':200,'optionsBottom':600,'applyTop':630,'applyBottom':680,'applyVisible':True},
   'optionScroll':{'after':120,'applyVisible':True},'cancel':{'beforeModel':'X3','afterModel':'X3','navigationsBefore':0,'navigationsAfter':0,'urlUnchanged':True,'resultUnchanged':True,'pickerClosed':True,'inputBlurred':True,'typedDraftApplied':False},
   'reopened':{'model':'X3','query':'' if mobile else 'X3','acceptedSelected':'true','draftAbsent':True},'applied':{'typed':'X5','expectedModel':applied,'model':applied,'urlModel':applied,'panelVisible':True},
   'immediateSelection':{'modelBeforeCollapse':selected,'urlModelBeforeCollapse':selected,'pickerStillOpen':True,'selectedPressed':'true','modelAfterCollapse':selected},
   'finalValues':{'market':'japan','make':'BMW','model':selected,'engineTo':'1498','powerTo':'160','city':'Новокузнецк','pathname':'/dealers/fixture' if dealer else '/cars/japan/BMW','dealerContext':'fixture' if dealer else None,'resultModel':selected,'cardTitles':['BMW '+x for x in selected.split('|')],'panelVisible':True},
   'explicitClose':{'kind':'outer-mobile-sheet' if mobile else 'model-picker-desktop','closed':True,'before':900,'after':900,'delta':0,'reopenedValuesPreserved':True,'bodyUnlockedAfterClose':True}}
  if not mobile:f['brand']={'maxHeight':650,'availableBelow':650,'up':False}
  r['cases'].append({'width':width,'height':900,'dealer':dealer,'passed':True,'checks':list(v.CHECKS),'screenshot':str(width)+'-'+('dealer' if dealer else 'public')+'.png','screenshotPhase':'model-picker','facts':f,'apiRequestCount':4})
 return r
def rejected(fn,label,rows):
 try:fn()
 except (v.ControlsRejected,c.CriteriaRejected) as e:rows.append({'name':label,'rejected':True,'errorCode':str(e)});return
 raise AssertionError('probe_accepted_'+label)
def seed_ci(root):
 core={'synthetic.py'};(root/'synthetic.py').write_bytes(b'synthetic criterion\n')
 criteria={'version':1,'kind':'release98-pre-ci-criteria-v1','readyForCiBinding':True,'controllerSha':c.CONTROLLER,'runtimeSha':c.RUNTIME,'frozenAt':'2026-12-03T09:00:00Z','requirements':dict(c.REQUIREMENTS),'files':{'synthetic.py':c.digest((root/'synthetic.py').read_bytes())}}
 run={'id':123456,'run_number':195,'run_attempt':1,'workflow_id':430265946,'head_sha':c.CONTROLLER,'head_branch':'main','event':'push','path':'.github/workflows/verify-china-photo-code.yml','repository':{'id':1289722938,'full_name':'jeep-jim/AvtoCena'},'created_at':'2026-12-03T09:01:00Z','updated_at':'2026-12-03T09:01:01Z','status':'in_progress','conclusion':None}
 raw=c.serialize(criteria);(root/'CRITERIA.json').write_bytes(raw);h=c.digest(raw)
 binding={'version':1,'kind':'release98-initial-ci-binding-v1','ready':True,'controllerSha':c.CONTROLLER,'runtimeSha':c.RUNTIME,'criteriaSha256':h,'runId':run['id'],'runNumber':run['run_number'],'attempt':1,'initialRun':run,'initialRunInputSha256':'1'*64,'boundAt':'2026-12-03T09:01:02Z'}
 (root/'ci-binding.json').write_bytes(c.serialize(binding));return core,criteria,run,binding,h,c.digest(c.serialize(binding))
def main():
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args();rows=[];positive=v.validate_report(report());assert positive['checks']==44
 mutations=[('wrong source',lambda r:r.update(sourceSha='1'*40)),('changed component hash',lambda r:r['sourceHashes'].update({next(iter(v.SOURCE_HASHES)):'1'*64})),
  ('build-only report',lambda r:r.update(buildOnly=True)),('missing case',lambda r:r['cases'].pop()),('missing check',lambda r:r['cases'][0]['checks'].pop()),
  ('desktop old height cap',lambda r:r['cases'][2]['facts']['picker'].update(maxHeight=400)),('market ordering',lambda r:r['cases'][0]['facts']['layout'].update(marketBeforeMake=False)),
  ('power ordering',lambda r:r['cases'][0]['facts']['layout'].update(powerTop=980)),('cancel applied draft',lambda r:r['cases'][0]['facts']['cancel'].update(typedDraftApplied=True)),
  ('cancel navigated',lambda r:r['cases'][0]['facts']['cancel'].update(navigationsAfter=1)),('lost mobile accepted model',lambda r:r['cases'][0]['facts']['applied'].update(model='X5')),
  ('dealer context lost',lambda r:r['cases'][1]['facts']['finalValues'].update(dealerContext=None)),('close left body locked',lambda r:r['cases'][0]['facts']['explicitClose'].update(bodyUnlockedAfterClose=False)),
  ('scroll moved',lambda r:r['cases'][0]['facts']['explicitClose'].update(after=903,delta=3)),('unexpected page error',lambda r:r['pageErrors'].append('synthetic')),('external request',lambda r:r['externalRequests'].append('synthetic')),
  ('unbounded extra field',lambda r:r.update(rawHtml='synthetic')),('nonfinite geometry',lambda r:r['cases'][0]['facts']['picker'].update(height=float('nan')))]
 for name,mutate in mutations:
  r=report();mutate(r);rejected(lambda:v.validate_report(r),name,rows)
 rejected(lambda:v.strict_json(b'{"passed":true,"passed":false}'),'duplicate JSON key',rows)
 with tempfile.TemporaryDirectory(prefix='controls-artifact-synthetic-') as tmp:
  root=pathlib.Path(tmp);d=root/v.ARTIFACT_PREFIX;d.mkdir(parents=True);(d/'results.json').write_bytes(c.serialize(report()))
  for name,size in v.PNG_NAMES.items():Image.new('RGB',size,'white').save(d/name)
  assert v.verify_controls_fixture(root)['fullyDecodedPngs']==4
  name=next(iter(v.PNG_NAMES));png=d/name;saved=png.read_bytes();png.write_bytes(saved[:40]);rejected(lambda:v.verify_controls_fixture(root),'truncated actual PNG',rows);png.write_bytes(saved)
  (d/'extra.json').write_text('{}');rejected(lambda:v.verify_controls_fixture(root),'extra archive file',rows);(d/'extra.json').unlink()
  wrong=d.with_name('wrong-prefix');d.rename(wrong);rejected(lambda:v.verify_controls_fixture(root),'wrong archive prefix',rows)
 with tempfile.TemporaryDirectory(prefix='ci-binding-synthetic-') as tmp:
  root=pathlib.Path(tmp);core,criteria,run,b,h,bh=seed_ci(root);c.validate_ci_binding(root,h,bh,core)
  for name,change in [('foreign controller',lambda r:r.update(head_sha='1'*40)),('wrong branch',lambda r:r.update(head_branch='work/synthetic')),('rerun',lambda r:r.update(run_attempt=2)),('wrong workflow',lambda r:r.update(workflow_id=1)),('known success',lambda r:r.update(status='completed',conclusion='success')),('known failure',lambda r:r.update(status='completed',conclusion='failure')),('run before criteria',lambda r:r.update(created_at='2026-12-03T08:59:00Z')),('future native read',lambda r:r.update(updated_at='2026-12-03T09:02:00Z'))]:
   r=copy.deepcopy(run);change(r);rejected(lambda:c.check_initial(r,criteria,b['boundAt']),name,rows)
  rejected(lambda:c.validate_ci_binding(root,'0'*64,bh,core),'wrong external criteria hash',rows)
  rejected(lambda:c.validate_ci_binding(root,h,'0'*64,core),'wrong external CI binding hash',rows)
  (root/'synthetic.py').write_bytes(b'changed');rejected(lambda:c.validate_ci_binding(root,h,bh,core),'changed frozen core',rows)
 result={'version':1,'kind':'release98-new-risks-probes-v1','passed':True,'syntheticPositiveReportChecks':44,'syntheticPositiveDecodedPngs':4,'syntheticPositiveCiBinding':True,'syntheticObjectsAreNotAcceptanceEvidence':True,'negativeCasesRejected':len(rows),'results':rows}
 with pathlib.Path(args.output).open('x') as out:out.write(json.dumps(result,indent=2)+'\n')
 print(json.dumps({'passed':True,'negativeCasesRejected':len(rows),'scope':'new CI binding and controls artifact only'}))
if __name__=='__main__':main()
