"""Local cache only. No storage credentials, recursive deletion or release pruning."""
import datetime, fcntl, hashlib, json, os, re, shutil, stat, subprocess, sys
from pathlib import Path

ROOT = Path('/var/lib/avtocena-china-verified')
LOCK = '/run/lock/avtocena-runtime-change.lock'
FILES = set('GENERATION.json source-ref.json details.sqlite query.sqlite FILTER_SEMANTICS.json FX_RECEIPT.json RECONCILIATION.json DISPOSITIONS.ndjson'.split())
ALL = FILES | {'checks', '.china-managed', '.verified'}
# Accepted publication 53058366046. Only valid while this exact mount serves.
INITIAL = [
    ['gen_china_53036499103_1', '40012dc0aa4d076709637ad38ae5e94466bd33be86faeb59dcb5f556cc316783'],
    ['gen_china_52768063426_1', 'ec30894ad54eb4e879b88e0afd1386edceec9c00879b9e5a13c1e1249e1bbbb1'],
]


def require(ok):
    if not ok:
        raise ValueError('local cache invariant')


def inspect_dir(d):
    require(d.parent == ROOT and re.fullmatch(r'gen_china_[0-9]+_[0-9]+', d.name))
    require(d.resolve(strict=True) == d and d.is_dir() and not os.path.ismount(d))
    require({p.name for p in d.iterdir()} == ALL)
    sig = {}
    for name in sorted(ALL):
        s = (d/name).lstat()
        require(stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and s.st_dev == ROOT.stat().st_dev)
        sig[name] = (s.st_ino, s.st_ctime_ns, s.st_size)
    raw = (d/'GENERATION.json').read_bytes()
    g = json.loads(raw)
    ref = json.loads((d/'source-ref.json').read_bytes())
    digest = hashlib.sha256(raw).hexdigest()
    require(ref['generationManifestSha256'] == digest and ref['generationId'] == g['generationId'] == d.name)
    require(g['market'] == 'china' and g['prepared'] and g['source']['supplierLatestVerified'] and g['rows'] > 0)
    stamp = datetime.datetime.fromisoformat(g['source']['sourceObservedAt'].replace('Z', '+00:00'))
    require(stamp.tzinfo is not None)
    checks = {}
    for line in (d/'checks').read_text().splitlines():
        h, name = line.split('  ')
        require(name in FILES and name not in checks and re.fullmatch('[0-9a-f]{64}', h))
        checks[name] = h
    require(checks.keys() == FILES and checks['GENERATION.json'] == digest)
    return digest, stamp, sig, checks


def run(*args):
    return subprocess.check_output(args, text=True, timeout=30).strip()


def live():
    config = Path('/etc/nginx/conf.d/avtocena-prepare.conf').read_text()
    port, = re.findall(r'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', config)
    apps = json.loads(run('docker', 'inspect', *run('docker', 'ps', '-aq').split()))
    app, = [c for c in apps if c['State']['Running'] and any(
        b['HostPort'] == port for bs in c['NetworkSettings']['Ports'].values() for b in bs or [])]
    env = dict(e.split('=', 1) for e in app['Config']['Env'])
    mount, = [m for m in app['Mounts'] if m['Destination'] == '/run/avtocena-china-generation']
    require(not mount['RW'] and mount['Type'] == 'bind')
    health = json.loads(run('curl', '-fsS', '--max-time', '8', '-H', 'Host: avtocena.com',
                            'http://127.0.0.1:'+port+'/api/health'))
    require(health['ok'] and health['releaseSha'] == env['AVTOCENA_RELEASE_SHA'])
    witness = ROOT/'.protected-v1.json'
    pair = json.loads(witness.read_bytes()) if witness.exists() else INITIAL
    active, rollback = pair
    require(ROOT/active[0] == Path(mount['Source']) and active[1] == env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256'])
    a, b = [inspect_dir(ROOT/name) for name, _ in pair]
    require(a[0] == active[1] and b[0] == rollback[1] and a[1] > b[1])
    return (pair, b[1], app['Id']), [Path(m['Source']).resolve() for c in apps for m in c['Mounts'] if m.get('Source')]


def busy(d, mounts):
    if any(p == d or d in p.parents or p in d.parents for p in mounts):
        return True
    if str(d) in Path('/proc/self/mountinfo').read_text():
        return True
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            if str(d) in (proc/'maps').read_text():
                return True
            for fd in [proc/'cwd', proc/'root', *(proc/'fd').iterdir()]:
                try:
                    if os.readlink(fd).startswith(str(d)):
                        return True
                except FileNotFoundError:
                    continue
        except (FileNotFoundError, ProcessLookupError):
            continue
    return False


def main(apply):
    require(ROOT.resolve(strict=True) == ROOT and ROOT.stat().st_uid == 0 and not ROOT.stat().st_mode & 0o077)
    # Hash outside the exclusive lease. Revalidate every file and both pins inside.
    with open(LOCK, 'rb') as lock:
        fcntl.flock(lock, fcntl.LOCK_SH)
        identity, mounts = live()
        pair, cutoff, _ = identity
        print('KEEP', pair[0][0], pair[1][0], flush=True)
        fcntl.flock(lock, fcntl.LOCK_UN)
        before = shutil.disk_usage(ROOT).free
        for d in sorted(ROOT.glob('gen_china_*')):
            if d.name in {row[0] for row in pair}:
                continue
            try:
                info = inspect_dir(d)
                if info[1] >= cutoff or busy(d, mounts):
                    print('HELD newer or referenced')
                    continue
                for name, expected in info[3].items():
                    h = hashlib.sha256()
                    with (d/name).open('rb') as stream:
                        for chunk in iter(lambda: stream.read(2**20), b''):
                            h.update(chunk)
                    require(h.hexdigest() == expected)
            except (ValueError, OSError, KeyError, TypeError):
                print('HELD unknown or incomplete')
                continue
            fcntl.flock(lock, fcntl.LOCK_EX)
            current, refs = live()
            require(current == identity and inspect_dir(d) == info and not busy(d, refs))
            if apply:
                for name in sorted(ALL):
                    (d/name).unlink()
                d.rmdir()
            print('REMOVED' if apply else 'ELIGIBLE', d.name, flush=True)
            fcntl.flock(lock, fcntl.LOCK_UN)
        fcntl.flock(lock, fcntl.LOCK_SH)
        require(live()[0] == identity)
        free = shutil.disk_usage(ROOT).free
        print('VERIFIED', before, free, free-before)


if __name__ == '__main__':
    main(sys.argv[1:] == ['--apply'])
