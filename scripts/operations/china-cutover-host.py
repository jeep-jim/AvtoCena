import fcntl
import hashlib
import json
import os
import re
import stat
import subprocess
from pathlib import Path

ROOT = Path('/var/lib/avtocena-china-verified')
NATIVE_ROOT = Path('/opt/avtocena/releases')
MOUNT = '/run/avtocena-china-generation'
PROXY = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
LOCK = Path('/run/lock/avtocena-runtime-change.lock')


class ObservationError(ValueError):
    pass


def require(condition, code):
    if not condition:
        raise ObservationError(code)


def docker(*args):
    return subprocess.check_output(['docker', *args], stderr=subprocess.DEVNULL, timeout=15)


def sha256_file(path, *, private=False):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as stream:
        metadata = os.fstat(stream.fileno())
        require(stat.S_ISREG(metadata.st_mode), 'manifest_type')
        if private:
            require(metadata.st_uid == 0 and metadata.st_nlink == 1 and not metadata.st_mode & 0o022,
                    'native_receipt_owner')
        data = stream.read(1024 * 1024 + 1)
    require(0 < len(data) <= 1024 * 1024, 'manifest_size')
    return hashlib.sha256(data).hexdigest(), json.loads(data)


def container_at_port(containers, port):
    candidates = [
        c for c in containers if c['State']['Running'] and any(
            binding.get('HostPort') == port
            for bindings in c['NetworkSettings']['Ports'].values() for binding in bindings or []
        )
    ]
    require(len(candidates) == 1, 'proxy_container_count')
    return candidates[0]['Id']


def overlaps_root(source, root):
    if not source.is_absolute():
        return False
    resolved = source.resolve()
    return any(path == root or root in path.parents or path in root.parents
               for path in (source, resolved))


def overlaps_native_generations(source):
    if not source.is_absolute():
        return False
    for candidate in (source, source.resolve()):
        if candidate == NATIVE_ROOT or candidate in NATIVE_ROOT.parents:
            return True
        if NATIVE_ROOT in candidate.parents:
            relative = candidate.relative_to(NATIVE_ROOT).parts
            if len(relative) == 1 or relative[1] == 'china-next':
                return True
    return False


def native_identity(source):
    require(NATIVE_ROOT in source.parents, 'native_source_path')
    parts = source.relative_to(NATIVE_ROOT).parts
    require(len(parts) == 4 and parts[1] == 'china-next' and parts[3] == 'generation'
            and re.fullmatch(r'[0-9a-f]{40}', parts[0]) and re.fullmatch(r'[0-9a-f]{32}', parts[2])
            and source.resolve(strict=True) == source, 'native_source_path')
    return parts[0], parts[2]


def mount_layout(source, env, labels, active):
    if source.parent == ROOT:
        require(source.resolve(strict=True) == source, 'verified_source_alias')
        return 'verified'
    require(not active, 'active_source_path')
    origin_release, origin_nonce = native_identity(source)
    serving_release = env.get('AVTOCENA_RELEASE_SHA', '')
    require(re.fullmatch(r'[0-9a-f]{40}', serving_release)
            and env.get('CATALOG_CHINA_LOCAL_GENERATION_DIR') == MOUNT, 'native_release_environment')
    nonce = labels.get('avtocena.china.nonce')
    require(nonce is None or nonce == origin_nonce, 'native_nonce_conflict')
    if nonce == origin_nonce and serving_release == origin_release:
        return 'native'
    return 'native-receipt'


def verify_retained_native_receipt(source, generation_id, digest, pricing):
    origin_release, origin_nonce = native_identity(source)
    registration = source.parent
    require(registration.stat().st_uid == 0 and not registration.stat().st_mode & 0o022,
            'native_registration_owner')
    _, plan = sha256_file(registration / 'PLAN.json', private=True)
    _, accepted = sha256_file(registration / 'ACCEPTED.json', private=True)
    common = {'nonce': origin_nonce, 'generationId': generation_id,
              'generationManifestSha256': digest, 'pricingRuntimeSha': pricing}
    require(plan.get('runtimeSha') == origin_release and all(plan.get(k) == v for k, v in common.items()),
            'native_plan_binding')
    require(accepted.get('version') == 1 and accepted.get('kind') == 'china-host-acceptance-v1'
            and accepted.get('release') == origin_release and all(accepted.get(k) == v for k, v in common.items())
            and accepted.get('browser', {}).get('passed') is True
            and re.fullmatch(r'sha256:[0-9a-f]{64}', accepted.get('imageId', ''))
            and accepted['imageId'] == plan.get('imageId'), 'native_acceptance_binding')


def observe():
    fd = os.open(LOCK, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as lock:
        require(stat.S_ISREG(os.fstat(lock.fileno()).st_mode), 'lock_type')
        fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
        require(ROOT.resolve(strict=True) == ROOT and ROOT.is_dir(), 'root_binding')
        conf = PROXY.read_bytes()
        ports = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', conf)
        require(len(ports) == 1, 'proxy_port_count')
        port = ports[0]
        ids = docker('ps', '-aq').decode().split()
        require(0 < len(ids) <= 100 and all(re.fullmatch(r'[0-9a-f]{12,64}', value) for value in ids),
                'container_inventory')
        containers = json.loads(docker('inspect', *ids))
        require(len(containers) == len(ids), 'container_inspect_count')
        active = container_at_port(containers, port.decode())
        references = []
        for c in containers:
            for m in c['Mounts']:
                source = Path(m['Source'])
                if (m.get('Destination') != MOUNT and not overlaps_root(source, ROOT)
                        and not overlaps_native_generations(source)):
                    continue
                require(m['Destination'] == MOUNT, 'protected_mount_destination')
                require(m['Type'] == 'bind', 'protected_mount_type')
                require(m['RW'] is False, 'protected_mount_writable')
                env = dict(item.split('=', 1) for item in c['Config']['Env'] if '=' in item)
                layout = mount_layout(source, env, c['Config'].get('Labels') or {}, c['Id'] == active)
                digest, manifest = sha256_file(source / 'GENERATION.json')
                generation_id = manifest['generationId']
                require(re.fullmatch(r'gen_china_[0-9]+_[0-9]+', generation_id)
                        and manifest['market'] == 'china'
                        and manifest['prepared'] is True, 'manifest_contract')
                if layout == 'verified':
                    require(generation_id == source.name, 'verified_generation_name')
                else:
                    pricing = env.get('CATALOG_CHINA_LOCAL_RUNTIME_SHA', '')
                    require(re.fullmatch(r'[0-9a-f]{40}', pricing) and manifest['runtimeSha'] == pricing,
                            'native_pricing_binding')
                    if layout == 'native-receipt':
                        verify_retained_native_receipt(source, generation_id, digest, pricing)
                require(env.get('CATALOG_CHINA_LOCAL_MANIFEST_SHA256') == digest, 'manifest_digest')
                release, image = env.get('AVTOCENA_RELEASE_SHA', ''), c['Image']
                require(re.fullmatch(r'[0-9a-f]{40}', release) and re.fullmatch(r'sha256:[0-9a-f]{64}', image),
                        'image_binding')
                present = subprocess.run(['docker', 'image', 'inspect', '--format', '{{.Id}}', image],
                                         capture_output=True, text=True, timeout=15, check=False)
                require(present.returncode in (0, 1), 'image_inspect')
                image_present = present.returncode == 0 and present.stdout.strip() == image
                references.append(dict(generationId=generation_id, manifestSha256=digest, imageId=image,
                                       storageLayout=layout,
                                       webReleaseSha=release, imagePresent=image_present, readOnly=True,
                                       active=c['Id'] == active, running=c['State']['Running']))
        require(PROXY.read_bytes() == conf and docker('ps', '-aq').decode().split() == ids, 'host_changed')
        require(sum(r['active'] for r in references) == 1, 'active_mount_count')
        return dict(kind='china-host-cutover-bindings-v1', references=references)


if __name__ == '__main__':
    try:
        print(json.dumps(observe(), separators=(',', ':')))
    except ObservationError as exc:
        raise SystemExit(f'bounded China host observation failed: {exc}') from None
    except BlockingIOError:
        raise SystemExit('bounded China host observation failed: lock_busy') from None
    except FileNotFoundError:
        raise SystemExit('bounded China host observation failed: missing_host_path') from None
    except subprocess.TimeoutExpired:
        raise SystemExit('bounded China host observation failed: docker_timeout') from None
    except subprocess.CalledProcessError:
        raise SystemExit('bounded China host observation failed: docker_command') from None
    except (OSError, ValueError, KeyError, subprocess.SubprocessError):
        raise SystemExit('bounded China host observation failed: invalid_host_metadata') from None
