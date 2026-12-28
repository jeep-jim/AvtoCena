"""Anonymous samples from a dedicated Linux runner. No credentials or application data."""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

root = Path(os.environ['RUNNER_TEMP'])
report = root / 'build-load.json'
stop = root / 'build-load.stop'
ready = root / 'build-load.done'


def sample():
    cpu = list(map(int, Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))
    mem = {line.split(':')[0]: int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines()}
    disk = os.statvfs('.')
    network = [line.split(':')[1].split() for line in Path('/proc/net/dev').read_text().splitlines()[2:]
               if line.split(':')[0].strip().startswith(('eth', 'en'))]
    return (time.monotonic(), sum(cpu), cpu[3]+cpu[4], (mem['MemTotal']-mem['MemAvailable'])*1024,
            (mem['SwapTotal']-mem['SwapFree'])*1024, disk.f_bavail*disk.f_frsize,
            sum(int(n[0]) for n in network), sum(int(n[8]) for n in network))


def write(data):
    tmp = report.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, separators=(',', ':'))+'\n')
    tmp.replace(report)


def monitor():
    first = prev = sample()
    data = dict(version=1, run=int(os.environ['GITHUB_RUN_ID']), attempt=int(os.environ['GITHUB_RUN_ATTEMPT']),
                job=os.environ['GITHUB_JOB'], workflow=os.environ['GITHUB_WORKFLOW_REF'].split('@')[0].split('/')[-1],
                started=int(time.time()), cores=os.cpu_count(), ramStart=first[3], ramPeak=first[3],
                swapPeak=first[4], diskFreeMin=first[5], cpuPeakPct=0, samples=1, maxGapSec=0, complete=False)
    write(data)
    while time.monotonic()-first[0] < 7*3600:
        for _ in range(20):
            if stop.exists():
                break
            time.sleep(.25)
        cur = sample()
        ticks = cur[1]-prev[1]
        busy = ticks-(cur[2]-prev[2])
        elapsed = cur[0]-first[0]
        data.update(samples=data['samples']+1, seconds=round(elapsed, 2),
                    maxGapSec=max(data['maxGapSec'], round(cur[0]-prev[0], 2)),
                    cpuPeakPct=max(data['cpuPeakPct'], round(100*busy/max(1,ticks), 2)),
                    cpuMeanPct=round(100*(1-(cur[2]-first[2])/max(1,cur[1]-first[1])), 2),
                    ramPeak=max(data['ramPeak'], cur[3]), swapPeak=max(data['swapPeak'], cur[4]),
                    diskFreeMin=min(data['diskFreeMin'], cur[5]),
                    receivedBytes=max(0,cur[6]-first[6]), sentBytes=max(0,cur[7]-first[7]))
        data['diskGrowthPeak'] = first[5]-data['diskFreeMin']
        data['complete'] = stop.exists()
        write(data)
        if data['complete']:
            ready.touch()
            return
        prev = cur


if __name__ == '__main__':
    mode, = sys.argv[1:]
    if mode == 'start':
        for path in (report, stop, ready):
            path.unlink(missing_ok=True)
        env = {key: os.environ[key] for key in ('GITHUB_RUN_ID','GITHUB_RUN_ATTEMPT','GITHUB_JOB',
                                                 'GITHUB_WORKFLOW_REF','RUNNER_TEMP','RUNNER_TRACKING_ID') if key in os.environ}
        subprocess.Popen([sys.executable, '-I', '-B', str(Path(__file__).resolve()), 'sample'],
                         env=env, start_new_session=True, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(40):
            if report.exists():
                break
            time.sleep(.1)
        else:
            raise RuntimeError('sampler did not start')
    elif mode == 'sample':
        monitor()
    elif mode == 'finish':
        stop.touch()
        for _ in range(40):
            if ready.exists():
                break
            time.sleep(.1)
        d = json.loads(report.read_text())
        d['statusBeforeUpload'] = os.environ.get('BUILD_STATUS','unknown')
        write(d)
        print('BUILD_LOAD_V1',json.dumps(d))
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as f:
            print('### Нагрузка машины сборки с момента получения кода', file=f)
            print('Секунды | CPU средний / пик | RAM пик, ГиБ | Прирост диска, ГиБ | Замеров', file=f)
            print('---|---|---|---|---',file=f)
            print(f"{d['seconds']} | {d['cpuMeanPct']}% / {d['cpuPeakPct']}% | {d['ramPeak']/2**30:.2f} | {d['diskGrowthPeak']/2**30:.2f} | {d['samples']}",file=f)
        if not d['complete']:
            raise RuntimeError('partial sample')
    else:
        raise ValueError('mode')
