#!/usr/bin/env python3
"""Verify the saved native evidence for one fixed main-reader run. No network."""
import datetime as dt
import hashlib
import io
import json
import pathlib
import re
import stat
import zipfile

ROOT=pathlib.Path(__file__).resolve().parent
PRIVATE=ROOT/'private'
SOURCE='6f2a4522f9ad0223d6281563cd8248b95dd8550e'
PARENT='864f1795c127a3d6b95d7b9b673228b3093f4338'
TREE='7e3649ba20b65ec6be76c67cd0e9bda138b6e88a'
RUN=47056119833
JOB=144079806661
ARTIFACT=15695480367
NAME='japan-acty-target-cache-read-main-20261203'
REPO='jeep-jim/AvtoCena'
REPO_ID=1289722938
TOTAL_CAP=2*1024*1024+2*65536
BOUND=ROOT.parent/'acty-target-cache-reader-main-bound864'
BOUND_REVIEW=ROOT.parent/'acty-target-cache-reader-main-bound864-review'
HASH=re.compile(r'^[a-f0-9]{64}$')


def need(value,code):
    if not value:raise ValueError(code)


def sha(raw):return hashlib.sha256(raw).hexdigest()


def parse(raw):
    def pairs(rows):
        result={}
        for key,value in rows:
            need(key not in result,'duplicate_json_key');result[key]=value
        return result
    def constant(_):raise ValueError('nonfinite_json')
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=constant)


def stamp(value):
    need(isinstance(value,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z',value),'timestamp')
    return dt.datetime.fromisoformat(value.replace('Z','+00:00'))


def integer(value,lo=0,hi=2**53-1):return type(value) is int and lo<=value<=hi


def file(name):return (PRIVATE/name).read_bytes()


def audit():
    run=parse(file('run.json'));jobs=parse(file('jobs.json'));artifacts=parse(file('artifacts-native.json'))
    commit=parse(file('commit.json'));compare=parse(file('compare.json'))
    manifest=parse((BOUND_REVIEW/'file-manifest.json').read_bytes())
    need(manifest['baseSha']==PARENT,'bound_parent')
    paths=[row['path'] for row in manifest['files']]
    need(commit['sha']==SOURCE and commit['tree']['sha']==TREE and [p['sha'] for p in commit['parents']]==[PARENT],'native_commit')
    need(compare['base_commit']['sha']==PARENT and compare['merge_base_commit']['sha']==PARENT
         and compare['ahead_by']==1 and compare['behind_by']==0 and compare['total_commits']==1,'native_compare')
    need([row['filename'] for row in compare['files']]==paths and all(row['status']=='added' for row in compare['files']),'native_three_adds')
    for expected,native in zip(manifest['files'],compare['files']):
        raw=(BOUND/expected['path']).read_bytes()
        need(sha(raw)==expected['sha256'] and len(raw)==expected['bytes'],'bound_source_bytes')
        blob=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
        need(blob==expected['gitBlob']==native['sha'],'native_blob_bytes')
    need(run['id']==RUN and run['head_sha']==SOURCE and run['head_branch']=='main'
         and run['path']==paths[0] and run['event']=='push' and run['run_number']==1 and run['run_attempt']==1,'native_run_binding')
    need(run['repository']['id']==REPO_ID and run['repository']['full_name']==REPO,'native_repository')
    need(run['status']=='completed' and run['conclusion']=='success','native_run_outcome')
    need(jobs['total_count']==len(jobs['jobs'])==1,'native_job_count')
    job=jobs['jobs'][0]
    need(job['id']==JOB and job['run_id']==RUN and job['run_attempt']==1 and job['head_sha']==SOURCE
         and job['head_branch']=='main' and job['name']=='inspect','native_job_binding')
    need(job['status']=='completed' and job['conclusion']=='success' and integer(job['runner_id'],1),'native_job_outcome')
    required=['Check out exact invocation source','Set up pinned Node','Verify one push and exact three-file source',
              'Validate standalone reader and offline guards','Read only three fixed saved objects',
              'Preserve only sanitized saved-object evidence']
    steps=job['steps'];need(all(s['status']=='completed' and s['conclusion']=='success' for s in steps),'native_steps')
    need([s['name'] for s in steps if s['name'] in required]==required,'native_guard_read_upload_order')
    readstep=next(s for s in steps if s['name']==required[4])
    need(artifacts['total_count']==len(artifacts['artifacts'])==1,'native_artifact_count')
    artifact=artifacts['artifacts'][0];owner=artifact['workflow_run']
    need(artifact['id']==ARTIFACT and artifact['name']==NAME and artifact['expired'] is False,'native_artifact')
    need(owner['id']==RUN and owner['head_sha']==SOURCE and owner['head_branch']=='main'
         and owner['repository_id']==owner['head_repository_id']==REPO_ID,'native_artifact_owner')
    archive=file('artifact.zip')
    need(len(archive)==artifact['size_in_bytes']==1029 and 'sha256:'+sha(archive)==artifact['digest'],'actual_zip_digest_size')
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        entries=z.infolist();need(len(entries)==1,'archive_entry_count');entry=entries[0]
        need(entry.filename==NAME+'.json' and not entry.is_dir() and not stat.S_ISLNK(entry.external_attr>>16)
             and not entry.flag_bits&1 and entry.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED)
             and 0<entry.file_size<=65536,'archive_entry')
        need(z.testzip() is None,'archive_crc');raw=z.read(entry)
    need(raw==file('reader-report.json'),'extracted_report_bytes');report=parse(raw)
    need(set(report)=={'schemaVersion','kind','observedAt','records','storageGets','bufferedBytes','supplierRequests',
        'siteRequests','storageWrites','historyReads','attribution','limitations','sourceSha','approvedParentSha','runId','runNumber','attempt'},'report_fields')
    need(report['schemaVersion']==1 and report['kind']=='japan-acty-target-cache-read-v1','report_schema')
    binding={'sourceSha':SOURCE,'approvedParentSha':PARENT,'runId':str(RUN),'runNumber':1,'attempt':1}
    need(all(report[k]==v for k,v in binding.items()),'report_binding')
    need(report['attribution']=='saved_objects_without_visitor_request_binding' and report['limitations']==[
        'failure_slots_are_global_and_volatile','missing_failure_metadata_does_not_prove_no_failure',
        'saved_detail_is_not_a_current_provider_response','age_and_identity_do_not_prove_full_admission'],'report_attribution')
    need(report['storageGets']==3 and integer(report['bufferedBytes'],0,TOTAL_CAP)
         and all(report[k]==0 for k in ['supplierRequests','siteRequests','storageWrites','historyReads']),'read_counters')
    observed=stamp(report['observedAt']);need(stamp(readstep['started_at'])<=observed<=stamp(readstep['completed_at']),'read_time_binding')
    rows=report['records'];need([r['slot'] for r in rows]==['detail','detail-failure','latest-failure'],'fixed_slot_order')
    common={'slot','readStatus','objectSha256','objectBytes'}
    detail_fields={'schemaVersion','observedAt','ageCategory','page','pageSize','received','rejected','stale','partial','itemsCount','expectedIdMatches','expectedTableMatches'}
    failure_fields={'startedAt','finishedAt','kind','outcome','page','pageSize','httpStatus','providerBot','providerBan','targetSqlMatches'}
    for i,row in enumerate(rows):
        need(set(row)==common|(detail_fields if i==0 else failure_fields),'record_fields')
        need(row['readStatus']=='ok' and HASH.fullmatch(row['objectSha256'])
             and integer(row['objectBytes'],1,2*1024*1024 if i==0 else 65536),'record_read_bounds')
    need(sum(row['objectBytes'] for row in rows)==report['bufferedBytes'],'actual_buffer_sum')
    detail=rows[0]
    need(detail['schemaVersion']==2 and detail['page']==detail['pageSize']==detail['received']==detail['itemsCount']==1
         and detail['rejected']==0 and detail['expectedIdMatches'] is True and detail['expectedTableMatches'] is True
         and detail['stale'] is False and detail['partial'] is None,'actual_detail_contract')
    age_delta=observed-stamp(detail['observedAt'])
    need(age_delta.microseconds%1000==0,'detail_age_precision')
    age_ms=age_delta.days*86400000+age_delta.seconds*1000+age_delta.microseconds//1000
    need(30*60*1000<=age_ms<7*86400*1000 and detail['ageCategory']=='30_minutes_to_under_7_days','detail_age_category')
    for row in rows[1:]:
        need(row['kind']=='detail' and row['outcome']=='empty_response' and row['httpStatus']==200
             and row['page']==row['pageSize']==1 and row['providerBot'] is False and row['providerBan'] is False
             and row['targetSqlMatches'] is False,'actual_failure_summary')
        need(stamp(row['startedAt'])<=stamp(row['finishedAt'])<=observed,'failure_times')
    identical_failures=all(rows[1][key]==rows[2][key] for key in rows[1] if key!='slot')
    need(identical_failures,'actual_duplicate_failure_slots')
    lograw=file('job.log');log=re.sub(r'\x1b\[[0-9;]*m','',lograw.decode('utf8','strict'));jsonlines=[]
    for line in log.splitlines():
        match=re.match(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z (\{.*\})$',line)
        if match:
            try:jsonlines.append(parse(match.group(1)))
            except ValueError:pass
    preflight=[r for r in jsonlines if isinstance(r,dict) and r.get('verified') is True]
    exported=[r for r in jsonlines if isinstance(r,dict) and r.get('kind')=='japan-acty-target-cache-read-v1']
    need(preflight==[{'schemaVersion':1,'verified':True,**binding}],'bound_preflight_log')
    need(exported==[report],'actual_log_equals_artifact_report')
    counters={}
    for key,want in [('tests',17),('pass',17),('fail',0),('cancelled',0),('skipped',0),('todo',0)]:
        values=re.findall(r'(?:ℹ |# )'+key+r' (\d+)\s*$',log,re.M);need(values==[str(want)],'native_test_totals');counters[key]=want
    need(sha(archive) in log,'native_upload_digest')
    old=ROOT.parent/'acty-target-cache-reader-actual-audit/git-safe/docs/operations/2026-12-03-japan-acty-cache-reader-failed-before-runner.json'
    need(sha(old.read_bytes())=='9b4104cbb46ed47a8965d052aa00a5a18a8a7a5dc7ac7063efb5e31f695306ee','old_failure_history_changed')
    local=lambda value:stamp(value).astimezone(dt.timezone(dt.timedelta(hours=7))).isoformat(timespec='milliseconds')
    return {'schemaVersion':1,'document':'japan-acty-fixed-main-reader-result','date':'2026-12-03','timezone':'Asia/Krasnoyarsk',
        'status':'actual_single_run_verified','auditPassed':True,'auditedAtUtc':dt.datetime.now(dt.timezone.utc).isoformat(),
        'native':{'runId':RUN,'jobId':JOB,'artifactId':ARTIFACT,'event':'push','runNumber':1,'attempt':1,'conclusion':'success',
            'sourceSha':SOURCE,'sourceTree':TREE,'soleParent':PARENT,'branch':'main','workflow':paths[0],
            'runUpdatedAtUtc':run['updated_at'],'runUpdatedAtKrasnoyarsk':local(run['updated_at']),
            'successfulJobSteps':len(steps),'failedJobSteps':0,'readStepStartedAtUtc':readstep['started_at'],
            'readStepCompletedAtUtc':readstep['completed_at'],
            'readStepReportedDurationSeconds':(stamp(readstep['completed_at'])-stamp(readstep['started_at'])).total_seconds(),
            'rawPushPayloadCollected':False,'beforeCreatedHeadEvidence':'Exact reviewed source guard succeeded; its native log receipt binds this source, parent, runNumber1 and attempt1.'},
        'source':{'files':manifest['files'],'nativeBlobBytesVerified':True,'exactThreeAdditionsVerified':True,
            'bindingReviewSha256':sha((BOUND_REVIEW/'binding-review.json').read_bytes()),
            'environment':'regcloud-staging','environmentProtectionsChanged':False},
        'artifact':{'name':NAME,'bytes':len(archive),'sha256':sha(archive),'nativeSizeAndDigestMatch':True,'crcPassed':True,
            'safeSingleJsonEntry':True,'reportBytes':len(raw),'reportSha256':sha(raw),'reportMatchesNativeLog':True},
        'nativeTests':counters,'jobLog':{'bytes':len(lograw),'sha256':sha(lograw),'rawLogExported':False},
        'observation':{'observedAtUtc':report['observedAt'],'observedAtKrasnoyarsk':local(report['observedAt']),
            'records':rows,'detailAgeMilliseconds':age_ms,'detailAgeSeconds':age_ms/1000,
            'detailAgeCalculation':'reader observedAt minus saved detail observedAt; original source time is preserved.',
            'detailAgeAtLeast30Minutes':True,'detailAgeStrictlyBelow7Days':True,'sameFailureBytesInBothGlobalSlots':identical_failures},
        'readBounds':{'actualGetCalls':3,'maximumGetCalls':3,'actualBufferedBytes':report['bufferedBytes'],
            'maximumBufferedBytes':TOTAL_CAP,'actualObjectBytes':[r['objectBytes'] for r in rows],
            'perObjectByteCaps':[2*1024*1024,65536,65536],'globalDeadlineMs':20000,
            'retriesInReviewedSource':0,'redirectsAllowed':False,'listCalls':0,'headCalls':0,
            'supplierRequests':0,'siteRequests':0,'storageWrites':0,'historyReads':0,
            'counterEvidence':'Actual exported receipt plus exact native source binding; no packet trace or raw object bodies are exported.'},
        'interpretation':[
            'The fixed saved target detail exists and the sanitized single row matches the expected Acty ID and stats table.',
            'At this observation it is older than30minutes and strictly younger than7days. Saved stale=false is an original stored flag, not proof of present provider freshness or full admission.',
            'Both global failure slots contain identical saved bytes for one detail empty_response summary with HTTP200; they are not two independent incidents.',
            'targetSqlMatches=false only says the exact fixed SQL predicate was not met. It does not identify another vehicle and does not prove that the target had no failure.',
            'The failure slots have no visitor/request/runtime binding. These records cannot establish the cause of the earlier Acty screenshot or a Wi-Fi/3G difference.',
            'The historical installed69 empty-array path was not failure-logged; absent target evidence cannot reconstruct that history.',
            'This storage observation does not substitute for a current provider response or the separate ordinary browser visit.'
        ],
        'history':{'originalFailedRunId':47047937199,'originalFailureCause':'unknown',
            'originalFailureAuditSha256':sha(old.read_bytes()),'oldAuditUnchanged':True,'noRerunPerformed':True},
        'auditInputs':{name:{'bytes':len(file(name)),'sha256':sha(file(name))} for name in
            ['run.json','jobs.json','artifacts-native.json','commit.json','compare.json']},
        'auditor':{'scriptSha256':sha(pathlib.Path(__file__).read_bytes()),'networkCallsByAuditScript':0,
            'providerOrSiteCallsByReviewer':0,'productionStorageCallsByReviewer':0,'githubWrites':0,
            'artifactDownloadCount':1,'ci195WaitedFor':False,'rootCheckoutEdits':0}}


if __name__=='__main__':
    result=audit()
    output=ROOT/'git-safe/docs/operations/2026-12-03-japan-acty-main-reader-result.json'
    output.parent.mkdir(parents=True,exist_ok=True)
    with output.open('x') as stream:json.dump(result,stream,ensure_ascii=False,indent=2);stream.write('\n')
    print(json.dumps({'auditPassed':True,'output':str(output),'sha256':sha(output.read_bytes()),
        'actualGetCalls':result['readBounds']['actualGetCalls'],'actualBufferedBytes':result['readBounds']['actualBufferedBytes'],
        'detailAgeMilliseconds':result['observation']['detailAgeMilliseconds'],'failureTargetMatches':[False,False]}))
