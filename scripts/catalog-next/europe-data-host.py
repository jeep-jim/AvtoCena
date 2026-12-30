"""Independent Europe data mirror. No container, nginx or other-market writes.

Only the controller's authenticated SSH stream supplies immutable files. The
local pointer is compared, atomically replaced and checked against the running
application. First preparation is dormant until the exact Europe code release.
"""
import base64
import datetime
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import sqlite3
import stat
import sys
import time

ROOT = Path('/opt/avtocena/catalog-europe')
CONFIG = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
LOCK = Path('/run/lock/avtocena-europe-generation.lock')
RUNTIME_LOCK = Path('/run/lock/avtocena-runtime-change.lock')
# A new Europe feed is bound to one exact runtime by the reviewed controller.
EUROPE_MODEL_SEARCH_RUNTIME = "bd4dd6dd48fa4fc7525f5f2c8952320eb67394a6"
# Separate direct child of575; the bd4 count candidate remains a distinct historical chain.
CATALOG_RECOVERY_RUNTIME = '4f8010b44e0f49dc1baa23ea083b2b37a5ce0b60'
CATALOG_RAIL_RUNTIME = '54ae09a7a3a28375d9c8b2afee478f041974799b'
CATALOG_BRAND_MODEL_RUNTIME = 'd6829545060101a69b6fa49aa456016ce28e9026'
CATALOG_AWD_RUNTIME = '79c53e0086323f14052233c9a30d0314c989bcba'
JAPAN_DRIVE_SPEED_RUNTIME = '058fe09b85a9e2ea60f078796d40e5a74e929731'
JAPAN_DRIVE_COMPLETE_RUNTIME = 'acb8861739661b24cd4134d060091f9f2ee80191'
CATALOG_IDENTITY_RUNTIME = 'a10b2aed9dc8f2c60e80c7004515a24b66ed441d'
JAPAN_NATIONAL_INITIAL_RUNTIME = '42ba7db03c0c2be3e508faecc1fd1ede17d2d44e'
JAPAN_NATIONAL_RUNTIME = 'e0f2adac391f7ef09c0fb468a051154cfaf75671'
JAPAN_NATIONAL_SUCCESSOR_RUNTIME = 'c8781a790678f8fe0483fb57acf5b34833fcc793'
JAPAN_LIFECYCLE_RUNTIME = 'd473c3d1037ed4607bff533a5102596ba202f5ab'
CATALOG_SEARCH_RUNTIME = '0b4841bcc6ce0642f4617a3fd075040e8cf48b30'
EUROPE_CATALOG_SEARCH_SUCCESSORS = (
    '2259a5debec4f98f6ffed3de4dd280fef00c5f84',
    '52c997ecc419047720ae0b8c162ff9cbc25ac67e',
    'b363b879d448b8c4498c4890cba324fdb3f9b61b',
    '6803798325288437d32528a270b2e59447167043',
    'f2ba9c563fa06ca87eddafa22bddc31ae7d3dd27',
    '0debcf853fd69fefdec39ebf44119ea0d46aebd2',
    'ebe5cac0c347427ee1d412d07f1ba3f2c4aa2e25',
    '57c99d70b295b7ffbc48c7538fe6d80022f4bb98',
    'd42c030372026089c2e6a7340abf07444a718c0b',
    '72f9fed03f38821986f5b1d23c452a219c3504d5',
    '81fa8745ad6dfe54a2e2b3423669a3afe911bd77',
    '8b06e19f168bf4d869b00de9a28a9173d54a16bf',
    '87390daea4d7a6bdc7c67db791bcdfdf783b0d97',
    '3c4f712ead60d0b62789a7cb9ba4f9ff4f33adfc',
    'aeac41c5a617c3c48217f7a9032628754070774f',
    'ece80d7832ce36461d229fd60c7016eb18a77031', 'e0f7abc5a31cc38c9f2c2dfe99f57e3648ab77e3','491eebd917b45a9beb5cde6694d7b4f870fc30ea',
    '58b9f63171b221e52104981a0bb839db1f784260', 'cc34bda98c52cc922a8ac9f48625d53c34655fd8',
    '758a17a9032348772ae8b12b82efb301177f2769',
    '36a04a9611c4389a112ba30e25991dcf8e37acbf',
    'a96c7914679b4256b33f5b3474be6b85bf2cbea3',
    '61c95691298392332cf16987bd7a3d09f3595689',
    'f9b2af5f42fe98c222592dcd06eec601e203e534',
    'eef58928b89550c8a9e935441e91538d3191971f',
    '583fe72e081b42f4358b4c6a2e95bac7f0b5ac11',
    '1cf2a3d8b9c5a7c3c285d18ed8a03a71000274b1',
    'b074442b85a9a7efcd00d7d21daf8617d810e58d',
    '318a46d56d2589db8210427aa581473da73370a5',
    'd082325924a10f159f6aae3a3c0c58ef813e5d6c','118dee0fa4c4749231855bc3ee6c1da517914253',
)
JAPAN_ACCEPTED_RUNTIME = '6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
JAPAN_RECOVERY_RUNTIME = 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
JAPAN_FIRST_RESULTS_RUNTIME = '9c045ef7a64c26c87da07f2534c66087c259b57d'
EUROPE_MODEL_SEARCH_SPEED_RUNTIME = "a67353144a500ac75a4128bd2ba63f6f8415f494"
FILES = {'GENERATION.json','details.sqlite','query.sqlite',
         'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'}
REQUIRED = FILES - {'DISPOSITIONS.ndjson'}
SHA = re.compile(r'[a-f0-9]{64}')
GEN = re.compile(r'gen_europe_[1-9]\d{0,19}_[1-9]\d{0,5}')
RESERVE = 2 * 1024 ** 3
CHUNK = 4 * 1024 ** 2

def need(value, code):
    if not value:
        raise RuntimeError('europe_host_' + code)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def encoded(value):
    return (json.dumps(value, separators=(',', ':'), ensure_ascii=False) + '\n').encode()

def regular(path, maximum=None):
    info = path.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == 0, 'regular_file')
    need(maximum is None or info.st_size <= maximum, 'file_size')
    return info

def directory(path, create=False):
    if create:
        path.mkdir(mode=0o755, parents=False, exist_ok=True)
    info = path.lstat()
    need(stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o022, 'directory')

def file_sha(path):
    before = regular(path)
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for part in iter(lambda: stream.read(CHUNK), b''):
            digest.update(part)
    after = regular(path)
    need((before.st_ino,before.st_size,before.st_mtime_ns) ==
         (after.st_ino,after.st_size,after.st_mtime_ns), 'file_changed')
    return digest.hexdigest()

def sync_directory(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)

def atomic_json(path, value, nonce):
    temporary = path.parent / ('.' + path.name + '.' + nonce)
    raw = encoded(value)
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        sync_directory(path.parent)
        need(path.read_bytes() == raw, 'atomic_readback')
    finally:
        temporary.unlink(missing_ok=True)
    return sha(raw)

def reference(row):
    need(isinstance(row,dict) and set(row) == {'generationId','manifestSha256'} and
         isinstance(row['generationId'],str) and GEN.fullmatch(row['generationId']) and
         isinstance(row['manifestSha256'],str) and SHA.fullmatch(row['manifestSha256']), 'reference')
    return row

def pointer(value):
    need(isinstance(value,dict) and set(value) == {'version','kind','market','current','rollback'} and
         value['version'] == 1 and value['kind'] == 'europe-local-accepted-v1' and value['market'] == 'europe', 'pointer')
    reference(value['current'])
    if value['rollback'] is not None:
        reference(value['rollback'])
        need(value['rollback']['generationId'] != value['current']['generationId'], 'pointer_duplicate')
    return value

def read_pointer():
    path = ROOT / 'accepted.json'
    if not path.exists():
        need(not path.is_symlink(), 'pointer_symlink')
        return None, None
    regular(path, 4096)
    raw = path.read_bytes()
    return pointer(json.loads(raw)), sha(raw)

def backend():
    regular(CONFIG, 1024 ** 2)
    raw = CONFIG.read_text()
    matches = re.findall(r'proxy_pass\s+http://127\.0\.0\.1:(\d+)\s*;',raw)
    need(len(set(matches)) == 1 and 3000 <= int(matches[0]) <= 3010, 'backend')
    return int(matches[0])

# The first request against a new cut opens both SQLite files, verifies
# their hashes and checks integrity. Only repeat the read, never publication.
def http_json(port, target):
    health = target == '/api/health'
    area = 'health' if health else 'search'
    for attempt,timeout in enumerate((60,30) if health else (120,60)):
        connection = http.client.HTTPConnection('127.0.0.1',port,timeout=timeout)
        try:
            connection.request('GET',target,headers={'Host':'avtocena.com','Accept':'application/json','Cache-Control':'no-cache'})
            response = connection.getresponse()
            if response.status != 200:
                if attempt == 0 and response.status in (502,503,504):
                    continue
                need(False,area + '_status_' + str(response.status))
            raw = response.read(4 * 1024 ** 2 + 1)
            need(len(raw) <= 4 * 1024 ** 2,area + '_size')
            try:
                value = json.loads(raw)
            except (ValueError,UnicodeError):
                need(False,area + '_json')
            need(isinstance(value,dict),area + '_json')
            return value, dict((key.lower(),value) for key,value in response.getheaders())
        except (TimeoutError,ConnectionError,http.client.IncompleteRead) as error:
            if attempt:
                need(False,area + ('_timeout' if isinstance(error,TimeoutError) else '_transport'))
        finally:
            connection.close()

class DockerConnection(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX,socket.SOCK_STREAM)
        self.sock.settimeout(30)
        self.sock.connect('/var/run/docker.sock')

def docker_get(target):
    connection = DockerConnection('localhost',timeout=30)
    try:
        connection.request('GET','/v1.52' + target)
        response = connection.getresponse()
        raw = response.read(8 * 1024 ** 2 + 1)
        need(response.status == 200 and len(raw) <= 8 * 1024 ** 2, 'docker_read')
        return json.loads(raw)
    except TimeoutError:
        need(False,'docker_timeout')
    except (OSError,http.client.HTTPException):
        need(False,'docker_transport')
    finally:
        connection.close()

def running_runtime():
    port = backend()
    found = []
    for row in docker_get('/containers/json'):
        if any(str(binding.get('PublicPort')) == str(port) and binding.get('IP') in ('127.0.0.1','0.0.0.0')
               for binding in row.get('Ports',[])):
            found.append(docker_get('/containers/' + row['Id'] + '/json'))
    need(len(found) == 1,'running_container')
    container = found[0]
    entries = container['Config']['Env']
    env = dict(item.split('=',1) for item in entries)
    need(len(env) == len(entries) and container['State']['Running'] and not container['HostConfig']['Privileged'], 'runtime')
    release = env.get('AVTOCENA_RELEASE_SHA')
    need(isinstance(release,str) and re.fullmatch(r'[a-f0-9]{40}',release),'runtime_sha')
    health,_ = http_json(port,'/api/health')
    need(health.get('ok') is True and health.get('releaseSha') == release and
         health.get('calculationVersion') == '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health')
    return {'release':release,'port':port,'container':container['Id']}

def validate_plan(value):
    fields = {'version','kind','market','runtimeSha','nonce','generation','previousPointerSha256','files','bootstrap'}
    need(isinstance(value,dict) and set(value) in (fields,fields | {'supersededBootstrap'}),'plan_fields')
    need(value['version'] == 1 and value['kind'] == 'europe-data-install-v1' and value['market'] == 'europe'
         and isinstance(value['runtimeSha'],str) and re.fullmatch(r'[a-f0-9]{40}',value['runtimeSha'])
         and isinstance(value['nonce'],str) and re.fullmatch(r'[a-f0-9]{32}',value['nonce'])
         and type(value['bootstrap']) is bool,'plan')
    reference(value['generation'])
    need(value['previousPointerSha256'] is None or isinstance(value['previousPointerSha256'],str)
         and SHA.fullmatch(value['previousPointerSha256']),'previous_hash')
    if 'supersededBootstrap' in value:
        superseded = reference(value['supersededBootstrap'])
        need(value['bootstrap'] and value['previousPointerSha256'] is not None
             and superseded['generationId'] != value['generation']['generationId'],'superseded_bootstrap')
    need(isinstance(value['files'],list) and len(value['files']) == len({row.get('name') for row in value['files']})
         and REQUIRED <= {row.get('name') for row in value['files']} <= FILES,'files')
    for row in value['files']:
        need(set(row) == {'name','bytes','sha256'} and type(row['bytes']) is int and row['bytes'] > 0
             and isinstance(row['sha256'],str) and SHA.fullmatch(row['sha256']),'file_descriptor')
    need(next(row['sha256'] for row in value['files'] if row['name'] == 'GENERATION.json') ==
         value['generation']['manifestSha256'],'manifest_binding')
    return value

def pinned_generations():
    if not (ROOT / 'generations').exists():
        return []
    files = {}
    for folder in (ROOT / 'generations').iterdir():
        if not GEN.fullmatch(folder.name):
            continue
        directory(folder)
        for name in ('details.sqlite','query.sqlite'):
            target = folder / name
            if target.exists():
                info = regular(target)
                files[(info.st_dev,info.st_ino)] = folder.name
    found = set()
    for process in Path('/proc').iterdir():
        if not process.name.isdigit():
            continue
        try:
            descriptors = list((process / 'fd').iterdir())
        except FileNotFoundError:
            continue
        except PermissionError:
            need(False,'reader_pins_unavailable')
        for descriptor in descriptors:
            try:
                info = descriptor.stat()
            except FileNotFoundError:
                continue
            except PermissionError:
                need(False,'reader_pins_unavailable')
            generation = files.get((info.st_dev,info.st_ino))
            if generation:
                found.add(generation)
    return sorted(found)

class Session:
    def __init__(self):
        self.plan = None
        self.lock = None
        self.runtime_lock = None
        self.ready = False
        self.published = False
        self.offsets = {}

    def acquire_lock(self):
        need(self.lock is None,'lock_sequence')
        self.lock = os.open(LOCK,os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW,0o600)
        info = os.fstat(self.lock)
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1,'lock')
        fcntl.flock(self.lock,fcntl.LOCK_EX | fcntl.LOCK_NB)

    def acquire_runtime_lock(self):
        # The application installer uses this exact lock. A dormant bootstrap
        # replacement cannot race a code release that starts reading the mirror.
        need(self.runtime_lock is None,'runtime_lock_sequence')
        self.runtime_lock = os.open(RUNTIME_LOCK,os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
        info = os.fstat(self.runtime_lock)
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1,'runtime_lock')
        fcntl.flock(self.runtime_lock,fcntl.LOCK_EX | fcntl.LOCK_NB)

    def assert_dormant_supersession(self):
        need(self.runtime_lock is not None,'supersede_runtime_lock')
        container = docker_get('/containers/' + self.runtime['container'] + '/json')
        entries = container.get('Config',{}).get('Env')
        mounts = container.get('Mounts')
        need(isinstance(entries,list) and all(isinstance(item,str) and '=' in item for item in entries)
             and isinstance(mounts,list) and all(isinstance(row,dict) for row in mounts),'supersede_runtime')
        need(not any(item.split('=',1)[0] == 'CATALOG_EUROPE_LOCAL_ROOT' for item in entries)
             and not any(row.get('Destination') == '/run/avtocena-europe-catalog'
                 or row.get('Source') == str(ROOT) or str(row.get('Source','')).startswith(str(ROOT) + '/')
                 for row in mounts),'supersede_live_runtime')
        protected = {self.plan['generation']['generationId'],self.plan['supersededBootstrap']['generationId']}
        need(not protected.intersection(pinned_generations()),'supersede_reader_pinned')

    def observe(self,params):
        if set(params) == {'runtimeShas'}:
            parent = 'd507e2cf1b5821d47497023e79150a45ea57a8af'
            historical = (parent,'5750359b0f5b04584f96d239fce4158cd2a4a863')
            successor = historical + (EUROPE_MODEL_SEARCH_RUNTIME,)
            model_search = isinstance(EUROPE_MODEL_SEARCH_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_RUNTIME) \
                and EUROPE_MODEL_SEARCH_RUNTIME != '0' * 40 and params['runtimeShas'] == list(successor)
            recovery_successor = historical + (CATALOG_RECOVERY_RUNTIME,)
            catalog_recovery = isinstance(CATALOG_RECOVERY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RECOVERY_RUNTIME) \
                and CATALOG_RECOVERY_RUNTIME != '0' * 40 and params['runtimeShas'] == list(recovery_successor)
            rail_successor = recovery_successor + (CATALOG_RAIL_RUNTIME,)
            catalog_rail = isinstance(CATALOG_RAIL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RAIL_RUNTIME) \
                and CATALOG_RAIL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(rail_successor)
            brand_model_successor = rail_successor + (CATALOG_BRAND_MODEL_RUNTIME,)
            catalog_brand_model = isinstance(CATALOG_BRAND_MODEL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_BRAND_MODEL_RUNTIME) \
                and CATALOG_BRAND_MODEL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(brand_model_successor)
            awd_successor = brand_model_successor + (CATALOG_AWD_RUNTIME,)
            catalog_awd = isinstance(CATALOG_AWD_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_AWD_RUNTIME) \
                and CATALOG_AWD_RUNTIME != '0' * 40 and CATALOG_AWD_RUNTIME not in brand_model_successor and params['runtimeShas'] == list(awd_successor)
            drive_speed_successor = awd_successor + (JAPAN_DRIVE_SPEED_RUNTIME,)
            japan_drive_speed = isinstance(JAPAN_DRIVE_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_SPEED_RUNTIME) \
                and JAPAN_DRIVE_SPEED_RUNTIME != '0' * 40 and JAPAN_DRIVE_SPEED_RUNTIME not in awd_successor and params['runtimeShas'] == list(drive_speed_successor)
            drive_complete_successor = drive_speed_successor + (JAPAN_DRIVE_COMPLETE_RUNTIME,)
            japan_drive_complete = isinstance(JAPAN_DRIVE_COMPLETE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_COMPLETE_RUNTIME) \
                and JAPAN_DRIVE_COMPLETE_RUNTIME != '0' * 40 and JAPAN_DRIVE_COMPLETE_RUNTIME not in drive_speed_successor and params['runtimeShas'] == list(drive_complete_successor)
            identity_title_successor = drive_complete_successor + (CATALOG_IDENTITY_RUNTIME,)
            catalog_identity = isinstance(CATALOG_IDENTITY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_IDENTITY_RUNTIME) \
                and CATALOG_IDENTITY_RUNTIME != '0' * 40 and CATALOG_IDENTITY_RUNTIME not in drive_complete_successor and params['runtimeShas'] == list(identity_title_successor)
            national_initial = identity_title_successor + (JAPAN_NATIONAL_INITIAL_RUNTIME,)
            initial_bound = (re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_INITIAL_RUNTIME)
                             and JAPAN_NATIONAL_INITIAL_RUNTIME not in identity_title_successor and JAPAN_NATIONAL_INITIAL_RUNTIME != '0'*40)
            japan_national_initial = initial_bound and params['runtimeShas'] == list(national_initial)
            national_successor = national_initial + (JAPAN_NATIONAL_RUNTIME,)
            japan_national = (initial_bound and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME)
                              and JAPAN_NATIONAL_RUNTIME not in national_initial and JAPAN_NATIONAL_RUNTIME != '0'*40
                              and params['runtimeShas'] == list(national_successor))
            combined_successor = national_successor + (JAPAN_NATIONAL_SUCCESSOR_RUNTIME,)
            japan_combined = (initial_bound and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME)
                              and JAPAN_NATIONAL_RUNTIME not in national_initial and JAPAN_NATIONAL_RUNTIME != '0'*40
                              and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_SUCCESSOR_RUNTIME)
                              and JAPAN_NATIONAL_SUCCESSOR_RUNTIME not in national_successor and JAPAN_NATIONAL_SUCCESSOR_RUNTIME != '0'*40
                              and params['runtimeShas'] == list(combined_successor))
            lifecycle_successor = combined_successor + (JAPAN_LIFECYCLE_RUNTIME,)
            japan_lifecycle = (isinstance(JAPAN_LIFECYCLE_RUNTIME,str)
                              and re.fullmatch(r'[a-f0-9]{40}',JAPAN_LIFECYCLE_RUNTIME)
                              and JAPAN_LIFECYCLE_RUNTIME != '0'*40 and JAPAN_LIFECYCLE_RUNTIME not in combined_successor
                              and params['runtimeShas'] == list(lifecycle_successor))
            speed_successor = historical + (EUROPE_MODEL_SEARCH_SPEED_RUNTIME,)
            model_search_speed = isinstance(EUROPE_MODEL_SEARCH_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_SPEED_RUNTIME) \
                and EUROPE_MODEL_SEARCH_SPEED_RUNTIME != '0' * 40 and params['runtimeShas'] == list(speed_successor)
            first_results = lifecycle_successor + (JAPAN_FIRST_RESULTS_RUNTIME,)
            accepted = first_results + (JAPAN_ACCEPTED_RUNTIME,)
            recovery = accepted + (JAPAN_RECOVERY_RUNTIME,)
            search = recovery + (CATALOG_SEARCH_RUNTIME,)
            allowed = search if params['runtimeShas'] == list(search) else recovery if params["runtimeShas"] == list(recovery) else accepted if params["runtimeShas"] == list(accepted) else first_results if params["runtimeShas"] == list(first_results) else lifecycle_successor if japan_lifecycle else combined_successor if japan_combined else national_successor if japan_national else national_initial if japan_national_initial else identity_title_successor if catalog_identity else drive_complete_successor if japan_drive_complete else drive_speed_successor if japan_drive_speed else awd_successor if catalog_awd else brand_model_successor if catalog_brand_model else rail_successor if catalog_rail else recovery_successor if catalog_recovery else speed_successor if model_search_speed else successor if model_search else historical
            need(params['runtimeShas'] == list(allowed),'observe_input')
        else:
            need(set(params) == {'runtimeSha'} and isinstance(params['runtimeSha'],str)
                 and re.fullmatch(r'[a-f0-9]{40}',params['runtimeSha']),'observe_input')
            allowed = (params['runtimeSha'],)
        runtime = running_runtime()
        # Only extend the complete, independently validated multi-reader chain.
        # Single-SHA sessions and every install/pointer check stay exact.
        if 'runtimeShas' in params and allowed[-1] == CATALOG_SEARCH_RUNTIME:
            allowed = (*allowed, *EUROPE_CATALOG_SEARCH_SUCCESSORS)
        need(runtime['release'] in allowed,'runtime_changed')
        if ROOT.exists():
            directory(ROOT)
            value,digest = read_pointer()
        else:
            need(not ROOT.is_symlink(),'root_symlink')
            value,digest = None,None
        need(running_runtime() == runtime,'runtime_changed')
        return {'version':1,'kind':'europe-host-observation-v1','runtimeSha':runtime['release'],
                'pointer':value,'pointerSha256':digest}

    def pins(self):
        directory(ROOT)
        return {'version':1,'kind':'europe-reader-pins-v1','generations':pinned_generations()}

    def verify_reference(self,params):
        need(set(params) == {'runtimeSha','generation','nonce'} and
             re.fullmatch(r'[a-f0-9]{40}',params['runtimeSha']) and
             re.fullmatch(r'[a-f0-9]{32}',params['nonce']),'verify_input')
        expected = reference(params['generation'])
        directory(ROOT)
        value,digest = read_pointer()
        need(value is not None and value['current'] == expected,'verify_pointer')
        runtime = running_runtime()
        need(runtime['release'] == params['runtimeSha'],'runtime_changed')
        result,headers = http_json(runtime['port'],'/api/catalog/search?market=europe&page=1&pageSize=1')
        prepared = result.get('preparedEurope') or {}
        need(result.get('ok') is True and type(result.get('total')) is int and result['total'] > 0
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-europe-generation') == expected['generationId']
             and headers.get('x-avtocena-europe-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == digest and running_runtime() == runtime,'verification_changed')
        return {'version':1,'kind':'europe-data-verification-v1','market':'europe','runtimeSha':runtime['release'],
                'generationId':expected['generationId'],'manifestSha256':expected['manifestSha256'],
                'nonce':params['nonce'],'pointerSha256':digest,'total':result['total'],'verified':True,
                'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}

    def retire(self,params):
        need(self.plan is None and set(params) == {'generation','pointerSha256'},'retire_input')
        target = reference(params['generation'])
        need(isinstance(params['pointerSha256'],str) and SHA.fullmatch(params['pointerSha256']),'retire_pointer')
        directory(ROOT)
        # A follower can collect several queued generations in this session.
        # Keep the same exclusive lock; every target still re-reads the pointer,
        # current/rollback set and open-reader descriptors below.
        if self.lock is None:
            self.acquire_lock()
        accepted,digest = read_pointer()
        need(digest == params['pointerSha256'] and accepted is not None,'retire_pointer_changed')
        protected = {row['generationId'] for row in (accepted['current'],accepted['rollback']) if row is not None}
        need(target['generationId'] not in protected,'retire_protected')
        need(target['generationId'] not in pinned_generations(),'retire_reader_pinned')
        folder = ROOT / 'generations' / target['generationId']
        if not folder.exists():
            need(not folder.is_symlink(),'retire_symlink')
            return {'removed':False,'alreadyAbsent':True,'generation':target}
        directory(folder)
        need(time.time() - folder.stat().st_mtime >= 3600,'retire_grace')
        manifest = folder / 'GENERATION.json'
        need(file_sha(manifest) == target['manifestSha256'],'retire_manifest')
        files = list(folder.iterdir())
        need(all(file.name in FILES for file in files),'retire_file_scope')
        for file in files:
            regular(file)
        need(read_pointer()[1] == digest,'retire_pointer_changed')
        removed = 0
        for file in sorted(files,key=lambda file:file.name == 'GENERATION.json'):
            removed += file.stat().st_size
            file.unlink()
        folder.rmdir()
        sync_directory(folder.parent)
        need(not folder.exists(),'retire_not_confirmed')
        return {'removed':True,'alreadyAbsent':False,'generation':target,'removedBytes':removed}

    def resume(self, params):
        need(isinstance(params,dict) and set(params) == {'plan','runtimeShas','preparedRuntimeSha'},'resume_input')
        plan = validate_plan(params['plan'])
        history,original = params['runtimeShas'],params['preparedRuntimeSha']
        need(not plan['bootstrap'] and plan['previousPointerSha256'] is not None and isinstance(history,list)
             and original in history,'resume_binding')
        # observe admits only the complete reviewed chain and requires the
        # running process to match it. init independently rechecks under lock.
        observed = self.observe({'runtimeShas':history})
        if history[-1] == CATALOG_SEARCH_RUNTIME and observed['runtimeSha'] not in history:
            successors = EUROPE_CATALOG_SEARCH_SUCCESSORS
            need(observed['runtimeSha'] in successors,'resume_runtime')
            history = history + list(successors[:successors.index(observed['runtimeSha'])+1])
        need(plan['runtimeSha'] in history and observed['runtimeSha'] == plan['runtimeSha'] and history.index(original) <= history.index(plan['runtimeSha']),
             'resume_runtime')
        return self.init(plan,reviewed=history[history.index(original):history.index(plan['runtimeSha'])+1])

    def init(self, value, *, reviewed=()):
        need(self.plan is None,'sequence')
        plan = validate_plan(value)
        if 'supersededBootstrap' in plan:
            self.acquire_runtime_lock()
        directory(ROOT.parent)
        directory(ROOT,create=True)
        directory(ROOT / 'generations',create=True)
        directory(ROOT / 'operations',create=True)
        self.acquire_lock()
        self.runtime = running_runtime()
        need(self.runtime['release'] == plan['runtimeSha'],'runtime_changed')
        previous,previous_sha = read_pointer()
        need(previous_sha == plan['previousPointerSha256'],'pointer_changed')
        if 'supersededBootstrap' in plan:
            need(previous is not None and previous['current'] == plan['supersededBootstrap']
                 and previous['rollback'] is None,'superseded_pointer')
        else:
            need(not plan['bootstrap'] or previous is None,'bootstrap_existing')
        self.plan,self.previous,self.previous_sha = plan,previous,previous_sha
        if 'supersededBootstrap' in plan:
            self.assert_dormant_supersession()
        self.destination = ROOT / 'generations' / plan['generation']['generationId']
        need(not self.destination.is_symlink(),'generation_symlink')
        self.staging = ROOT / 'generations' / ('.stage-' + plan['nonce'])
        self.journal = ROOT / 'operations' / (plan['nonce'] + '.json')
        if self.journal.exists():
            regular(self.journal,1024 ** 2)
            prior = json.loads(self.journal.read_bytes())
            journal_plan = prior.get('plan')
            # Only the serving process may advance while the same unfinished
            # publication is retried. Never change its generation, hashes,
            # nonce, previous pointer, bootstrap mode or file descriptors.
            same_plan = journal_plan == plan
            if not same_plan and reviewed and prior.get('status') in ('staging','prepared'):
                old_runtime = validate_plan(journal_plan)['runtimeSha']
                same_plan = old_runtime in reviewed[:-1] and journal_plan == dict(plan,runtimeSha=old_runtime)
            same_previous = prior.get('version') == 1 and prior.get('kind') == 'europe-host-operation-v1' and \
                same_plan and prior.get('previous') == previous and prior.get('previousPointerSha256') == previous_sha
            # A rollback can restore the exact previous pointer and then lose
            # its journal acknowledgement. Only that same pointer/plan and the
            # fully verified immutable candidate can resume. An unknown or
            # third pointer was already refused before any staging operation.
            restored_before_journal = self.destination.exists() and prior.get('status') in ('dormant','published_unconfirmed','verified')
            need(same_previous and (prior.get('status') in ('staging','prepared','rolled_back')
                 or restored_before_journal),'journal_changed')
        if self.destination.exists():
            directory(self.destination)
            need({file.name for file in self.destination.iterdir()} == {row['name'] for row in plan['files']},'generation_file_set')
            for row in plan['files']:
                need(regular(self.destination / row['name']).st_size == row['bytes'] and
                     file_sha(self.destination / row['name']) == row['sha256'],'generation_existing_changed')
                self.offsets[row['name']] = row['bytes']
            self.ready = True
        else:
            directory(self.staging,create=True)
            existing = {file.name for file in self.staging.iterdir()}
            need(existing <= {row['name'] for row in plan['files']},'stage_file_set')
            for row in plan['files']:
                target = self.staging / row['name']
                if target.exists():
                    info = regular(target)
                    need(info.st_size <= row['bytes'],'stage_size')
                    if info.st_size == row['bytes']:
                        need(file_sha(target) == row['sha256'],'stage_checksum')
                        self.offsets[row['name']] = row['bytes']
                    else:
                        # An incomplete acknowledged transfer was never exposed.
                        # Recreate only this private staging file from its exact
                        # immutable saved object; no provider request is involved.
                        target.unlink()
        usage = os.statvfs(ROOT)
        total = sum(row['bytes'] for row in plan['files'])
        # Existing complete files were just hash-verified and need no second
        # allocation. Incomplete staging files were reset above and must be
        # uploaded from zero; retain the same fixed reserve in either case.
        remaining = sum(row['bytes'] - self.offsets.get(row['name'],0) for row in plan['files'])
        need(usage.f_bavail * usage.f_frsize >= remaining + RESERVE,'disk_space')
        self.save('staging')
        return {'version':1,'kind':'europe-data-stage-ready-v1','nonce':plan['nonce'],
                'generation':plan['generation'],'bytes':total,'remainingUploadBytes':remaining,
                'availableDiskBytes':usage.f_bavail * usage.f_frsize,
                'ready':self.ready,'received':self.offsets}

    def save(self,status):
        return atomic_json(self.journal,{'version':1,'kind':'europe-host-operation-v1',
            'plan':self.plan,'previous':self.previous,'previousPointerSha256':self.previous_sha,
            'status':status,'at':datetime.datetime.now(datetime.timezone.utc).isoformat()},self.plan['nonce'])

    def upload(self,params):
        need(self.plan is not None and not self.ready and set(params) == {'name','offset','bytes','sha256'},'upload')
        name = params['name']
        row = next((item for item in self.plan['files'] if item['name'] == name),None)
        offset = self.offsets.get(name,0)
        need(row and type(params['offset']) is int and params['offset'] == offset
             and type(params['bytes']) is int and 0 < params['bytes'] <= CHUNK
             and offset + params['bytes'] <= row['bytes'] and SHA.fullmatch(params['sha256']),'upload_scope')
        raw = sys.stdin.buffer.read(params['bytes'])
        need(len(raw) == params['bytes'] and sha(raw) == params['sha256'],'upload_bytes')
        path = self.staging / name
        flags = os.O_WRONLY | os.O_NOFOLLOW | (os.O_CREAT | os.O_EXCL if offset == 0 else os.O_APPEND)
        fd = os.open(path,flags,0o600)
        try:
            need(os.fstat(fd).st_size == offset,'upload_offset')
            with os.fdopen(fd,'ab') as stream:
                stream.write(raw)
                stream.flush()
                os.fsync(stream.fileno())
        except BaseException:
            raise
        self.offsets[name] = offset + len(raw)
        if self.offsets[name] == row['bytes']:
            need(file_sha(path) == row['sha256'],'upload_checksum')
            path.chmod(0o400)
        return {'name':name,'receivedBytes':self.offsets[name],'complete':self.offsets[name] == row['bytes']}

    def finish(self):
        need(self.plan is not None and not self.ready,'sequence')
        for row in self.plan['files']:
            need(self.offsets.get(row['name']) == row['bytes'] and file_sha(self.staging / row['name']) == row['sha256'],'file_incomplete')
        manifest = json.loads((self.staging / 'GENERATION.json').read_bytes())
        need(manifest.get('version') == 1 and manifest.get('kind') == 'europe-local-generation-v1'
             and manifest.get('market') == 'europe' and 'minimumYear' in manifest and manifest['minimumYear'] is None
             and manifest.get('generationId') == self.plan['generation']['generationId'],'manifest')
        for name in ['query.sqlite','details.sqlite']:
            database = sqlite3.connect('file:' + str(self.staging / name) + '?mode=ro&immutable=1',uri=True)
            try:
                need(database.execute('PRAGMA quick_check').fetchone() == ('ok',),'database_integrity')
            finally:
                database.close()
        need(read_pointer()[1] == self.previous_sha,'pointer_changed')
        need(running_runtime() == self.runtime,'runtime_changed')
        os.rename(self.staging,self.destination)
        sync_directory(self.destination.parent)
        self.ready = True
        self.save('prepared')
        return {'version':1,'kind':'europe-data-prepared-v1','generation':self.plan['generation'],'verified':True}

    def publish(self):
        need(self.ready and not self.published,'sequence')
        need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        if 'supersededBootstrap' in self.plan:
            self.assert_dormant_supersession()
            need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        self.next = pointer({'version':1,'kind':'europe-local-accepted-v1','market':'europe',
                             'current':self.plan['generation'],
                             'rollback':None if self.plan['bootstrap'] or self.previous is None else self.previous['current']})
        self.next_sha = atomic_json(ROOT / 'accepted.json',self.next,self.plan['nonce'])
        self.published = True
        self.save('dormant' if self.plan['bootstrap'] else 'published_unconfirmed')
        return {'version':1,'kind':'europe-data-published-v1','generation':self.plan['generation'],
                'pointerSha256':self.next_sha,'bootstrap':self.plan['bootstrap']}

    def verify(self):
        need(self.published and not self.plan['bootstrap'],'sequence')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        value,headers = http_json(self.runtime['port'],'/api/catalog/search?market=europe&page=1&pageSize=1')
        prepared = value.get('preparedEurope') or {}
        expected = self.plan['generation']
        need(value.get('ok') is True and type(value.get('total')) is int and value['total'] > 0
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-europe-generation') == expected['generationId']
             and headers.get('x-avtocena-europe-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        self.save('verified')
        return {'version':1,'kind':'europe-data-verification-v1','market':'europe','runtimeSha':self.runtime['release'],
                'generationId':expected['generationId'],'manifestSha256':expected['manifestSha256'],
                'nonce':self.plan['nonce'],'pointerSha256':self.next_sha,'total':value['total'],'verified':True,
                'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}

    def rollback(self):
        need(self.published and read_pointer()[1] == self.next_sha,'rollback_changed')
        if 'supersededBootstrap' in self.plan:
            need(running_runtime() == self.runtime,'rollback_runtime_changed')
            self.assert_dormant_supersession()
        if self.previous is None:
            (ROOT / 'accepted.json').unlink()
            sync_directory(ROOT)
            need(read_pointer() == (None,None),'rollback_readback')
        else:
            atomic_json(ROOT / 'accepted.json',self.previous,self.plan['nonce'])
            need(read_pointer()[0] == self.previous,'rollback_readback')
        self.published = False
        self.save('rolled_back')
        return {'rolledBack':True,'generation':None if self.previous is None else self.previous['current']}

    def close(self):
        if self.lock is not None:
            os.close(self.lock)
            self.lock = None
        if self.runtime_lock is not None:
            os.close(self.runtime_lock)
            self.runtime_lock = None
        return {'closed':True}

def failure_code(error, method):
    # Do not emit raw exceptions, host paths, response bodies or request data.
    if type(error) is RuntimeError and re.fullmatch(r'europe_host_[a-z0-9_]+',str(error)):
        return str(error)
    if method not in ('init','resume','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close'):
        method = 'protocol'
    if isinstance(error,TimeoutError): reason = 'timeout'
    elif isinstance(error,sqlite3.Error): reason = 'sqlite'
    elif isinstance(error,http.client.HTTPException): reason = 'http'
    elif isinstance(error,(ValueError,UnicodeError)): reason = 'decode'
    elif isinstance(error,OSError): reason = 'io'
    else: reason = 'failed'
    return 'europe_host_' + method + '_' + reason

def main():
    session = Session()
    print(json.dumps({'version':1,'kind':'europe-host-ready-v1'}),flush=True)
    sequence = 0
    method = None
    try:
        for raw in sys.stdin.buffer:
            method = None
            need(len(raw) <= 1024 ** 2,'input_size')
            request = json.loads(raw)
            need(set(request) == {'id','method','params'} and request['id'] == sequence + 1,'protocol')
            sequence += 1
            method,params = request['method'],request['params']
            need(method in {'init','resume','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close'},'method')
            result = getattr(session,method)(params) if method in {'init','resume','upload','observe','verify_reference','retire'} else getattr(session,method)()
            print(json.dumps({'id':sequence,'ok':True,'result':result},separators=(',',':')),flush=True)
            if method == 'close':
                return
    except BaseException as error:
        code = failure_code(error, method)
        print(json.dumps({'id':sequence,'ok':False,'error':code}),flush=True)
        raise SystemExit(1)
    finally:
        session.close()

if __name__ == '__main__':
    main()
