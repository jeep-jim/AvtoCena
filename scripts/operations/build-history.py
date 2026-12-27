"""Read only public run metadata, no logs, titles, inputs or identities."""
import collections
import datetime as dt
import json
import os
from pathlib import Path
import time
import urllib.parse
import urllib.request

base = 'https://api.github.com/repos/jeep-jim/AvtoCena/actions/'
now = int(time.time())
rows = {}
def stamp(t):
    return dt.datetime.fromtimestamp(t,dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

def get(path):
    request=urllib.request.Request(base+path, headers={'Authorization':'Bearer '+os.environ['GH_TOKEN']})
    for retry in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                return json.load(response)
        except OSError:
            if retry==2:
                raise
            time.sleep(3)

def collect(start,end):
    for page in range(1,11):
        result=get('runs?'+urllib.parse.urlencode(dict(created=stamp(start)+'..'+stamp(end),branch='main',
                   per_page=100,page=page,exclude_pull_requests='true')))
        if result['total_count']>=1000:
            if start>=end:
                raise RuntimeError('API range overflow')
            mid=(start+end)//2
            collect(start,mid)
            collect(mid+1,end)
            return
        for item in result['workflow_runs']:
            if (item.get('head_repository') or {}).get('id')!=1289722938:
                continue
            rows[item['id']]={k:item.get(k) for k in ('id','run_attempt','path','event','created_at','run_started_at','updated_at','status','conclusion')}
        if len(result['workflow_runs'])<100:
            return

collect(now-3*86400,now)
counts=collections.Counter(r['conclusion'] or 'pending' for r in rows.values())
print('HISTORY',len(rows),dict(counts))
jobs=[]
# Include the last full China publication on the initial run for comparison.
ids=[51984003330] if os.getenv('INITIAL')=='true' else []
families={'catalog-next-'+m+'-cycle.yml' for m in ['green','europe','georgia','korea','uae']}
families.update(['catalog-next-china-daily.yml','aleado-japan-cycle.yml','verify-china-photo-code.yml',
                 'web-accounts-image.yml','web-domain-image.yml','home-ui-image-build.yml','ci.yml','aleado-web-candidate.yml','catalog-next-china-photo-release.yml','web-domain-contracts.yml'])
families.update('catalog-next-'+m+'-ci.yml' for m in ['georgia-cycle','green-cycle','korea','uae'])
limit=480
selected=[r['id'] for r in rows.values() if r['status']=='completed' and r['path'].split('/')[-1] in families]
for rid in dict.fromkeys(ids+sorted(selected,reverse=True)[:limit]):
    for page in range(1,11):
        result=get(f'runs/{rid}/jobs?per_page=100&page={page}')
        for j in result['jobs']:
            if not j['started_at'] or not j['completed_at'] or j['conclusion']=='skipped':
                continue
            elapsed=(dt.datetime.fromisoformat(j['completed_at'])-dt.datetime.fromisoformat(j['started_at'])).total_seconds()
            jobs.append(dict(run=rid,job=j['id'],start=j['started_at'],end=j['completed_at'],seconds=elapsed,result=j['conclusion']))
        if len(result['jobs'])<100:
            break
    if rid==51984003330:
        print('CHINA_BASELINE', [j['seconds'] for j in jobs if j['run']==rid])
    time.sleep(.25)
events=sorted((point,delta) for j in jobs if j['seconds']>0 for point,delta in [(j['start'],1),(j['end'],-1)])
active=peak=0
for point,delta in events:
    active+=delta
    peak=max(peak,active)
print('JOB_HISTORY',len(jobs),'peak concurrent jobs in sample',peak,'omitted runs',max(0,len(selected)-limit))
Path(os.environ['RUNNER_TEMP'],'build-history.json').write_text(json.dumps(dict(asOf=stamp(now),runs=list(rows.values()),
    jobs=jobs,peakConcurrentJobsInSample=peak,omittedSelectedRuns=max(0,len(selected)-limit))))
