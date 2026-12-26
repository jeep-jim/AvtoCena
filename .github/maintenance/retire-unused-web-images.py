"""Retire obsolete, untagged AvtoCena web builds only. Never remove containers or volumes."""
import datetime as dt
import fcntl
import json
import re
import shutil
import subprocess
import sys
import time


def eligible(image, protected, now):
    cfg = image.get('Config') or {}
    revision = (cfg.get('Labels') or {}).get('org.opencontainers.image.revision', '')
    if not (re.fullmatch('sha256:[a-f0-9]{64}', image['Id']) and
            re.fullmatch('[a-f0-9]{40}', revision) and
            image['Id'] not in protected and not image.get('RepoTags') and not image.get('RepoDigests') and
            cfg.get('WorkingDir') == '/app' and cfg.get('Cmd') == ['node', 'apps/web/server.js']):
        return False
    created = dt.datetime.fromisoformat(image['Created'].replace('Z', '+00:00'))
    return created.tzinfo is not None and now - created.timestamp() > 48 * 3600


def docker(*args):
    return subprocess.check_output(['docker', *args], timeout=90, text=True).strip()


def protected_images():
    ids = docker('ps', '-aq', '--no-trunc').split()
    if not ids:
        raise RuntimeError('missing_containers')
    return set(docker('container', 'inspect', '--format', '{{.Image}}', *ids).split())


def retained_images(record):
    if len(record)!=2 or not all(re.fullmatch('sha256:[a-f0-9]{64}',v) for v in record):
        raise ValueError('missing current or rollback image')
    return set(record)


def main():
    if sys.argv[1:2] != ['--apply']:
        raise SystemExit('explicit --apply required')
    with open('/run/lock/avtocena-runtime-change.lock','a') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('busy: retry on next maintenance window')
            return
        retained = retained_images(sys.argv[2:])
        before = shutil.disk_usage('/').free
        protected = protected_images() | retained
        now = time.time()
        images = sorted(set(docker('image','ls','--filter','dangling=true','--no-trunc','-q').split()))
        removed = []
        for uid in images:
            if not re.fullmatch('sha256:[a-f0-9]{64}',uid):
                raise ValueError('image id')
            image, = json.loads(docker('image','inspect',uid))
            if image['Id'] != uid or not eligible(image,protected,now):
                continue
            current, = json.loads(docker('image','inspect',uid))
            if current['Id'] != uid or not eligible(current,protected_images() | protected,now):
                continue
            docker('image','rm','--no-prune',uid)
            removed.append(uid)
            print('removed',uid,flush=True)
        print(json.dumps(dict(scanned=len(images),removed=len(removed),freeBefore=before,
                              freeAfter=shutil.disk_usage('/').free)))


if __name__ == '__main__':
    main()
