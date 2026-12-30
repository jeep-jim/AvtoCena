"""Independent Green/Georgia data mirror, closed to these two markets. No container, nginx or other-market writes.

Only the controller's authenticated SSH stream supplies immutable files. The
local pointer is compared, atomically replaced and checked against the running
application. First preparation is dormant until the exact market code release.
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

MARKET = sys.argv[1] if len(sys.argv) == 2 else None
if MARKET not in ('green','georgia'):
    raise RuntimeError('parser_host_market')
MINIMUM_YEAR = None if MARKET == 'green' else 2015
API_TARGET = '/api/catalog/green?page=1&pageSize=1' if MARKET == 'green' else '/api/catalog/georgia?page=1&pageSize=1'
PREPARED_KEY = 'preparedGreen' if MARKET == 'green' else 'preparedGeorgia'
ROOT = Path('/opt/avtocena/catalog-' + MARKET)
CONFIG = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
LOCK = Path('/run/lock/avtocena-' + MARKET + '-generation.lock')
RUNTIME_LOCK = Path('/run/lock/avtocena-runtime-change.lock')
COMMON_FILES = {'GENERATION.json','details.sqlite','query.sqlite',
                'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'}
FILES = COMMON_FILES | ({'SOURCE.json'} if MARKET == 'georgia' else set())
REQUIRED = FILES
SHA = re.compile(r'[a-f0-9]{64}')
GEN = re.compile(r'gen_' + MARKET + r'_[1-9]\d{0,15}_[1-9]\d{0,15}')
RESERVE = 2 * 1024 ** 3
CHUNK = 4 * 1024 ** 2
# Only exact reviewed successor chains extend the three-entry bound.
GREEN_UI_SERVING_CHAIN = ('b638952e1c32255b2aa44999894c4712532cdafb',
    '21abbc5081cfda6175d237fd3a3b11c0d6b7194b','c57909c8456dfd81ce7175f9e7bf59d4190bf2f3','6e493dd3c8ddf86dc44904391ca69cd9454d39c5')
GREEN_FILTER_SERVING_CHAIN = GREEN_UI_SERVING_CHAIN + ('4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e',)
GEORGIA_FILTER_SERVING_CHAIN = GREEN_FILTER_SERVING_CHAIN[1:]
# Japan preserves the exact C6 -> C7 chain before its own runtime.
JAPAN_SHARED_LINKS_RUNTIME = 'eaf038b01410a29b6f209473ce8eec7b06fd3130'
GREEN_JAPAN_SERVING_CHAIN = GREEN_FILTER_SERVING_CHAIN + (JAPAN_SHARED_LINKS_RUNTIME,)
GEORGIA_JAPAN_SERVING_CHAIN = GREEN_JAPAN_SERVING_CHAIN[1:]
GEORGIA_RECOMMENDATIONS_RUNTIME = 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93'
GREEN_RECOMMENDATIONS_SERVING_CHAIN = GREEN_JAPAN_SERVING_CHAIN + (GEORGIA_RECOMMENDATIONS_RUNTIME,)
GEORGIA_RECOMMENDATIONS_SERVING_CHAIN = GREEN_RECOMMENDATIONS_SERVING_CHAIN[1:]
# Bind only after the exact recommendations predecessor is actually accepted.
JAPAN_DRIVE_RUNTIME = '8f04ee098658b4c0930f3c47e69a23040a8af462'
GREEN_JAPAN_DRIVE_SERVING_CHAIN = GREEN_RECOMMENDATIONS_SERVING_CHAIN + (JAPAN_DRIVE_RUNTIME,)
GEORGIA_JAPAN_DRIVE_SERVING_CHAIN = GREEN_JAPAN_DRIVE_SERVING_CHAIN[1:]
JAPAN_DRIVE_COUNT_RUNTIME = 'cddbf8b56612f71b4a18f55417adde16704109ad'
GREEN_JAPAN_DRIVE_COUNT_SERVING_CHAIN = GREEN_JAPAN_DRIVE_SERVING_CHAIN + (JAPAN_DRIVE_COUNT_RUNTIME,)
GEORGIA_JAPAN_DRIVE_COUNT_SERVING_CHAIN = GREEN_JAPAN_DRIVE_COUNT_SERVING_CHAIN[1:]
# Exact reviewed page-fill child; all earlier chain members remain required.
JAPAN_DRIVE_PAGE_FILL_RUNTIME = '69cdca83705f61b76d8a11062b68b2cba996a710'
GREEN_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN = GREEN_JAPAN_DRIVE_COUNT_SERVING_CHAIN + (JAPAN_DRIVE_PAGE_FILL_RUNTIME,)
GEORGIA_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN = GREEN_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN[1:]
EUROPE_LOCAL_RUNTIME = 'd507e2cf1b5821d47497023e79150a45ea57a8af'
GREEN_EUROPE_SERVING_CHAIN = GREEN_JAPAN_DRIVE_COUNT_SERVING_CHAIN + (EUROPE_LOCAL_RUNTIME,)
GEORGIA_EUROPE_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_COUNT_SERVING_CHAIN + (EUROPE_LOCAL_RUNTIME,)
JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME = '5750359b0f5b04584f96d239fce4158cd2a4a863'
GREEN_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN = GREEN_EUROPE_SERVING_CHAIN + (JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME,)
GEORGIA_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN = GEORGIA_EUROPE_SERVING_CHAIN + (JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME,)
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
JAPAN_ACCEPTED_RUNTIME = '6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
JAPAN_RECOVERY_RUNTIME = 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
JAPAN_FIRST_RESULTS_RUNTIME = '9c045ef7a64c26c87da07f2534c66087c259b57d'
EUROPE_MODEL_SEARCH_SPEED_RUNTIME = "a67353144a500ac75a4128bd2ba63f6f8415f494"
GREEN_MODEL_SEARCH_SERVING_CHAIN = GREEN_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_RUNTIME,)
GREEN_CATALOG_RECOVERY_SERVING_CHAIN = GREEN_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (CATALOG_RECOVERY_RUNTIME,)
GREEN_CATALOG_RAIL_SERVING_CHAIN = GREEN_CATALOG_RECOVERY_SERVING_CHAIN + (CATALOG_RAIL_RUNTIME,)
GREEN_CATALOG_BRAND_MODEL_SERVING_CHAIN = GREEN_CATALOG_RAIL_SERVING_CHAIN + (CATALOG_BRAND_MODEL_RUNTIME,)
GREEN_CATALOG_AWD_SERVING_CHAIN = GREEN_CATALOG_BRAND_MODEL_SERVING_CHAIN + (CATALOG_AWD_RUNTIME,)
GREEN_JAPAN_DRIVE_SPEED_SERVING_CHAIN = GREEN_CATALOG_AWD_SERVING_CHAIN + (JAPAN_DRIVE_SPEED_RUNTIME,)
GREEN_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN = GREEN_JAPAN_DRIVE_SPEED_SERVING_CHAIN + (JAPAN_DRIVE_COMPLETE_RUNTIME,)
GREEN_CATALOG_IDENTITY_SERVING_CHAIN = GREEN_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN + (CATALOG_IDENTITY_RUNTIME,)
GREEN_MODEL_SEARCH_SPEED_SERVING_CHAIN = GREEN_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_SPEED_RUNTIME,)
GEORGIA_MODEL_SEARCH_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_RUNTIME,)
GEORGIA_CATALOG_RECOVERY_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (CATALOG_RECOVERY_RUNTIME,)
GEORGIA_CATALOG_RAIL_SERVING_CHAIN = GEORGIA_CATALOG_RECOVERY_SERVING_CHAIN + (CATALOG_RAIL_RUNTIME,)
GEORGIA_CATALOG_BRAND_MODEL_SERVING_CHAIN = GEORGIA_CATALOG_RAIL_SERVING_CHAIN + (CATALOG_BRAND_MODEL_RUNTIME,)
GEORGIA_CATALOG_AWD_SERVING_CHAIN = GEORGIA_CATALOG_BRAND_MODEL_SERVING_CHAIN + (CATALOG_AWD_RUNTIME,)
GEORGIA_JAPAN_DRIVE_SPEED_SERVING_CHAIN = GEORGIA_CATALOG_AWD_SERVING_CHAIN + (JAPAN_DRIVE_SPEED_RUNTIME,)
GEORGIA_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_SPEED_SERVING_CHAIN + (JAPAN_DRIVE_COMPLETE_RUNTIME,)
GEORGIA_CATALOG_IDENTITY_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN + (CATALOG_IDENTITY_RUNTIME,)
GEORGIA_MODEL_SEARCH_SPEED_SERVING_CHAIN = GEORGIA_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_SPEED_RUNTIME,)
GEORGIA_GALLERY_RUNTIME = '41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3'
GREEN_GALLERY_SERVING_CHAIN = GREEN_RECOMMENDATIONS_SERVING_CHAIN + (GEORGIA_GALLERY_RUNTIME,)
GEORGIA_GALLERY_SERVING_CHAIN = GREEN_GALLERY_SERVING_CHAIN[1:]

def need(value, code):
    if not value:
        raise RuntimeError('parser_host_' + code)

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
         value['version'] == 1 and value['kind'] == MARKET + '-local-accepted-v1' and value['market'] == MARKET, 'pointer')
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

def served_rows(expected):
    manifest_path = ROOT / 'generations' / expected['generationId'] / 'GENERATION.json'
    need(file_sha(manifest_path) == expected['manifestSha256'],'served_manifest')
    manifest = json.loads(manifest_path.read_bytes())
    need(type(manifest.get('rows')) is int and manifest['rows'] >= 0,'served_rows')
    return manifest['rows']

def backend():
    regular(CONFIG, 1024 ** 2)
    raw = CONFIG.read_text()
    matches = re.findall(r'proxy_pass\s+http://127\.0\.0\.1:(\d+)\s*;',raw)
    need(len(set(matches)) == 1 and 3000 <= int(matches[0]) <= 3010, 'backend')
    return int(matches[0])

def http_json(port, target):
    connection = http.client.HTTPConnection('127.0.0.1',port,timeout=60)
    try:
        connection.request('GET',target,headers={'Host':'avtocena.com','Accept':'application/json','Cache-Control':'no-cache'})
        response = connection.getresponse()
        raw = response.read(4 * 1024 ** 2 + 1)
        need(response.status == 200 and len(raw) <= 4 * 1024 ** 2, 'http')
        return json.loads(raw), dict((key.lower(),value) for key,value in response.getheaders())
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
    need(isinstance(value,dict) and set(value) == fields,'plan_fields')
    need(value['version'] == 1 and value['kind'] == MARKET + '-data-install-v1' and value['market'] == MARKET
         and isinstance(value['runtimeSha'],str) and re.fullmatch(r'[a-f0-9]{40}',value['runtimeSha'])
         and isinstance(value['nonce'],str) and re.fullmatch(r'[a-f0-9]{32}',value['nonce'])
         and type(value['bootstrap']) is bool,'plan')
    reference(value['generation'])
    need(value['previousPointerSha256'] is None or isinstance(value['previousPointerSha256'],str)
         and SHA.fullmatch(value['previousPointerSha256']),'previous_hash')
    need(isinstance(value['files'],list) and len(value['files']) == len({row.get('name') for row in value['files']})
         and REQUIRED <= {row.get('name') for row in value['files']} <= FILES,'files')
    for row in value['files']:
        need(set(row) == {'name','bytes','sha256'} and type(row['bytes']) is int and (row['bytes'] > 0 or row['bytes'] == 0 and row['name'] == 'DISPOSITIONS.ndjson')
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

    def assert_dormant(self):
        need(self.runtime_lock is not None,'bootstrap_runtime_lock')
        container = docker_get('/containers/' + self.runtime['container'] + '/json')
        entries = container.get('Config',{}).get('Env')
        mounts = container.get('Mounts')
        need(isinstance(entries,list) and all(isinstance(item,str) and '=' in item for item in entries)
             and isinstance(mounts,list) and all(isinstance(row,dict) for row in mounts),'bootstrap_runtime')
        need(not any(item.split('=',1)[0] == 'CATALOG_' + MARKET.upper() + '_LOCAL_ROOT' for item in entries)
             and not any(row.get('Destination') == '/run/avtocena-' + MARKET + '-catalog'
                 or row.get('Source') == str(ROOT) or str(row.get('Source','')).startswith(str(ROOT) + '/')
                 for row in mounts),'bootstrap_live_runtime')
        need(not pinned_generations(),'bootstrap_reader_pinned')

    def observe(self,params):
        need(set(params) in ({'runtimeSha'},{'runtimeShas'}),'observe_input')
        allowed = [params['runtimeSha']] if 'runtimeSha' in params else params['runtimeShas']
        filter_chain = GEORGIA_FILTER_SERVING_CHAIN if MARKET == 'georgia' else GREEN_FILTER_SERVING_CHAIN
        japan_chain = GEORGIA_JAPAN_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_SERVING_CHAIN
        recommendations_chain = GEORGIA_RECOMMENDATIONS_SERVING_CHAIN if MARKET == 'georgia' else GREEN_RECOMMENDATIONS_SERVING_CHAIN
        recommendations = isinstance(GEORGIA_RECOMMENDATIONS_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',GEORGIA_RECOMMENDATIONS_RUNTIME) and allowed == list(recommendations_chain)
        drive_chain = GEORGIA_JAPAN_DRIVE_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_SERVING_CHAIN
        drive_count_chain = GEORGIA_JAPAN_DRIVE_COUNT_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_COUNT_SERVING_CHAIN
        drive_count = isinstance(JAPAN_DRIVE_COUNT_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_COUNT_RUNTIME) and allowed == list(drive_count_chain)
        europe_chain = GEORGIA_EUROPE_SERVING_CHAIN if MARKET == 'georgia' else GREEN_EUROPE_SERVING_CHAIN
        model_search_chain = GEORGIA_MODEL_SEARCH_SERVING_CHAIN if MARKET == 'georgia' else GREEN_MODEL_SEARCH_SERVING_CHAIN
        model_search = isinstance(EUROPE_MODEL_SEARCH_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_RUNTIME) and EUROPE_MODEL_SEARCH_RUNTIME != '0' * 40 and allowed == list(model_search_chain)
        catalog_identity_chain = GEORGIA_CATALOG_IDENTITY_SERVING_CHAIN if MARKET == 'georgia' else GREEN_CATALOG_IDENTITY_SERVING_CHAIN
        catalog_identity = isinstance(CATALOG_IDENTITY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_IDENTITY_RUNTIME) and CATALOG_IDENTITY_RUNTIME != '0' * 40 and allowed == list(catalog_identity_chain)
        national_initial_chain = catalog_identity_chain + (JAPAN_NATIONAL_INITIAL_RUNTIME,)
        initial_bound = (re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_INITIAL_RUNTIME)
                         and JAPAN_NATIONAL_INITIAL_RUNTIME != '0'*40 and JAPAN_NATIONAL_INITIAL_RUNTIME not in catalog_identity_chain)
        japan_national = initial_bound and (allowed == list(national_initial_chain)
                          or re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME) and JAPAN_NATIONAL_RUNTIME != '0'*40
                          and JAPAN_NATIONAL_RUNTIME not in national_initial_chain and allowed == list(national_initial_chain + (JAPAN_NATIONAL_RUNTIME,)))
        japan_national = japan_national or (initial_bound and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME)
                          and JAPAN_NATIONAL_RUNTIME != '0'*40 and JAPAN_NATIONAL_RUNTIME not in national_initial_chain
                          and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_SUCCESSOR_RUNTIME) and JAPAN_NATIONAL_SUCCESSOR_RUNTIME != '0'*40
                          and JAPAN_NATIONAL_SUCCESSOR_RUNTIME not in national_initial_chain + (JAPAN_NATIONAL_RUNTIME,)
                          and allowed == list(national_initial_chain + (JAPAN_NATIONAL_RUNTIME,JAPAN_NATIONAL_SUCCESSOR_RUNTIME)))
        lifecycle_chain = national_initial_chain + (JAPAN_NATIONAL_RUNTIME,JAPAN_NATIONAL_SUCCESSOR_RUNTIME,JAPAN_LIFECYCLE_RUNTIME)
        japan_lifecycle = (isinstance(JAPAN_LIFECYCLE_RUNTIME,str)
                           and re.fullmatch(r'[a-f0-9]{40}',JAPAN_LIFECYCLE_RUNTIME) and JAPAN_LIFECYCLE_RUNTIME != '0'*40
                           and len(set(lifecycle_chain)) == len(lifecycle_chain) and allowed in (list(lifecycle_chain),list(lifecycle_chain + (JAPAN_FIRST_RESULTS_RUNTIME,)),list(lifecycle_chain + (JAPAN_FIRST_RESULTS_RUNTIME,JAPAN_ACCEPTED_RUNTIME)),list(lifecycle_chain + (JAPAN_FIRST_RESULTS_RUNTIME,JAPAN_ACCEPTED_RUNTIME,JAPAN_RECOVERY_RUNTIME)),list(lifecycle_chain + (JAPAN_FIRST_RESULTS_RUNTIME,JAPAN_ACCEPTED_RUNTIME,JAPAN_RECOVERY_RUNTIME,CATALOG_SEARCH_RUNTIME))))
        japan_national = japan_national or japan_lifecycle
        japan_drive_complete_chain = GEORGIA_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN
        japan_drive_complete = isinstance(JAPAN_DRIVE_COMPLETE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_COMPLETE_RUNTIME) and JAPAN_DRIVE_COMPLETE_RUNTIME != '0' * 40 and allowed == list(japan_drive_complete_chain)
        japan_drive_speed_chain = GEORGIA_JAPAN_DRIVE_SPEED_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_SPEED_SERVING_CHAIN
        japan_drive_speed = isinstance(JAPAN_DRIVE_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_SPEED_RUNTIME) and JAPAN_DRIVE_SPEED_RUNTIME != '0' * 40 and allowed == list(japan_drive_speed_chain)
        catalog_awd_chain = GEORGIA_CATALOG_AWD_SERVING_CHAIN if MARKET == 'georgia' else GREEN_CATALOG_AWD_SERVING_CHAIN
        catalog_awd = isinstance(CATALOG_AWD_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_AWD_RUNTIME) and CATALOG_AWD_RUNTIME != '0' * 40 and allowed == list(catalog_awd_chain)
        catalog_brand_model_chain = GEORGIA_CATALOG_BRAND_MODEL_SERVING_CHAIN if MARKET == 'georgia' else GREEN_CATALOG_BRAND_MODEL_SERVING_CHAIN
        catalog_brand_model = isinstance(CATALOG_BRAND_MODEL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_BRAND_MODEL_RUNTIME) and CATALOG_BRAND_MODEL_RUNTIME != '0' * 40 and allowed == list(catalog_brand_model_chain)
        catalog_rail_chain = GEORGIA_CATALOG_RAIL_SERVING_CHAIN if MARKET == 'georgia' else GREEN_CATALOG_RAIL_SERVING_CHAIN
        catalog_rail = isinstance(CATALOG_RAIL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RAIL_RUNTIME) and CATALOG_RAIL_RUNTIME != '0' * 40 and allowed == list(catalog_rail_chain)
        catalog_recovery_chain = GEORGIA_CATALOG_RECOVERY_SERVING_CHAIN if MARKET == 'georgia' else GREEN_CATALOG_RECOVERY_SERVING_CHAIN
        model_search_speed_chain = GEORGIA_MODEL_SEARCH_SPEED_SERVING_CHAIN if MARKET == 'georgia' else GREEN_MODEL_SEARCH_SPEED_SERVING_CHAIN
        catalog_recovery = isinstance(CATALOG_RECOVERY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RECOVERY_RUNTIME) and CATALOG_RECOVERY_RUNTIME != '0' * 40 and allowed == list(catalog_recovery_chain)
        model_search_speed = isinstance(EUROPE_MODEL_SEARCH_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_SPEED_RUNTIME) and EUROPE_MODEL_SEARCH_SPEED_RUNTIME != '0' * 40 and allowed == list(model_search_speed_chain)
        page_fill_europe_chain = GEORGIA_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN
        page_fill_europe = isinstance(JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME) and JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME != '0' * 40 and allowed == list(page_fill_europe_chain)
        europe = isinstance(EUROPE_LOCAL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_LOCAL_RUNTIME) and EUROPE_LOCAL_RUNTIME != '0' * 40 and allowed == list(europe_chain)
        drive_page_fill_chain = GEORGIA_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN if MARKET == 'georgia' else GREEN_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN
        drive_page_fill = isinstance(JAPAN_DRIVE_PAGE_FILL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_PAGE_FILL_RUNTIME) and allowed == list(drive_page_fill_chain)
        drive = isinstance(JAPAN_DRIVE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_RUNTIME) and allowed == list(drive_chain)
        gallery_chain = GEORGIA_GALLERY_SERVING_CHAIN if MARKET == 'georgia' else GREEN_GALLERY_SERVING_CHAIN
        gallery = isinstance(GEORGIA_GALLERY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',GEORGIA_GALLERY_RUNTIME) and allowed == list(gallery_chain)
        need(isinstance(allowed,list) and (1 <= len(allowed) <= 3
             or MARKET == 'green' and (allowed == list(GREEN_UI_SERVING_CHAIN) or allowed == list(GREEN_FILTER_SERVING_CHAIN))
             or MARKET == 'georgia' and allowed == list(GEORGIA_FILTER_SERVING_CHAIN)
             or allowed == list(japan_chain) or recommendations or drive or drive_count or drive_page_fill or gallery or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national) and len(set(allowed)) == len(allowed)
             and ('runtimeShas' not in params or filter_chain[-1] not in allowed or allowed in (list(filter_chain),list(japan_chain),list(recommendations_chain)) or drive or drive_count or drive_page_fill or gallery or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or japan_chain[-1] not in allowed or allowed in (list(japan_chain),list(recommendations_chain)) or drive or drive_count or drive_page_fill or gallery or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or GEORGIA_RECOMMENDATIONS_RUNTIME not in allowed or recommendations or drive or drive_count or drive_page_fill or gallery or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_RUNTIME is None or JAPAN_DRIVE_RUNTIME not in allowed or drive or drive_count or drive_page_fill or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_COUNT_RUNTIME is None or JAPAN_DRIVE_COUNT_RUNTIME not in allowed or drive_count or drive_page_fill or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_PAGE_FILL_RUNTIME is None or JAPAN_DRIVE_PAGE_FILL_RUNTIME not in allowed or drive_page_fill or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or GEORGIA_GALLERY_RUNTIME is None or GEORGIA_GALLERY_RUNTIME not in allowed or gallery)
             and ('runtimeShas' not in params or EUROPE_LOCAL_RUNTIME is None or EUROPE_LOCAL_RUNTIME not in allowed or europe or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME not in allowed or page_fill_europe or model_search or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or EUROPE_MODEL_SEARCH_RUNTIME not in allowed or model_search)
             and ('runtimeShas' not in params or EUROPE_MODEL_SEARCH_SPEED_RUNTIME not in allowed or model_search_speed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or CATALOG_RECOVERY_RUNTIME not in allowed or catalog_recovery or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or CATALOG_RAIL_RUNTIME not in allowed or catalog_rail or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or CATALOG_BRAND_MODEL_RUNTIME not in allowed or catalog_brand_model or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or CATALOG_AWD_RUNTIME not in allowed or catalog_awd or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_SPEED_RUNTIME not in allowed or japan_drive_speed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_DRIVE_COMPLETE_RUNTIME not in allowed or japan_drive_complete or catalog_identity or japan_national)
             and ('runtimeShas' not in params or CATALOG_IDENTITY_RUNTIME not in allowed or catalog_identity or japan_national)
             and ('runtimeShas' not in params or JAPAN_NATIONAL_INITIAL_RUNTIME not in allowed or japan_national)
             and ('runtimeShas' not in params or JAPAN_NATIONAL_RUNTIME not in allowed or japan_national)
             and ('runtimeShas' not in params or JAPAN_NATIONAL_SUCCESSOR_RUNTIME not in allowed or japan_national)
             and ('runtimeShas' not in params or JAPAN_LIFECYCLE_RUNTIME not in allowed or japan_lifecycle)
             and all(isinstance(value,str) and re.fullmatch(r'[a-f0-9]{40}',value) for value in allowed),'observe_input')
        runtime = running_runtime()
        # Only extend the complete, independently validated multi-reader chain.
        # Single-SHA sessions and every install/pointer check stay exact.
        if 'runtimeShas' in params and allowed[-1] == CATALOG_SEARCH_RUNTIME:
            allowed = (*allowed, '2259a5debec4f98f6ffed3de4dd280fef00c5f84', '52c997ecc419047720ae0b8c162ff9cbc25ac67e','b363b879d448b8c4498c4890cba324fdb3f9b61b','6803798325288437d32528a270b2e59447167043','f2ba9c563fa06ca87eddafa22bddc31ae7d3dd27','0debcf853fd69fefdec39ebf44119ea0d46aebd2','ebe5cac0c347427ee1d412d07f1ba3f2c4aa2e25','57c99d70b295b7ffbc48c7538fe6d80022f4bb98','d42c030372026089c2e6a7340abf07444a718c0b','72f9fed03f38821986f5b1d23c452a219c3504d5','81fa8745ad6dfe54a2e2b3423669a3afe911bd77','8b06e19f168bf4d869b00de9a28a9173d54a16bf','87390daea4d7a6bdc7c67db791bcdfdf783b0d97','3c4f712ead60d0b62789a7cb9ba4f9ff4f33adfc','aeac41c5a617c3c48217f7a9032628754070774f','ece80d7832ce36461d229fd60c7016eb18a77031', 'e0f7abc5a31cc38c9f2c2dfe99f57e3648ab77e3','491eebd917b45a9beb5cde6694d7b4f870fc30ea',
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
                       'd082325924a10f159f6aae3a3c0c58ef813e5d6c','118dee0fa4c4749231855bc3ee6c1da517914253',)
        need(runtime['release'] in allowed,'runtime_changed')
        if ROOT.exists():
            directory(ROOT)
            value,digest = read_pointer()
        else:
            need(not ROOT.is_symlink(),'root_symlink')
            value,digest = None,None
        need(running_runtime() == runtime,'runtime_changed')
        return {'version':1,'kind':MARKET + '-host-observation-v1','runtimeSha':runtime['release'],
                'pointer':value,'pointerSha256':digest}

    def pins(self):
        directory(ROOT)
        return {'version':1,'kind':MARKET + '-reader-pins-v1','generations':pinned_generations()}

    def complete_bootstrap_source(self,params):
        """Complete only the exact saved SOURCE omitted by the old dormant installer.

        The original seven-file journal and pointer remain unchanged. The
        manifest supplies bytes only when their exact saved descriptor agrees;
        no source collection, pricing, restore or acceptance occurs here.
        """
        need(MARKET == 'georgia' and self.plan is None and isinstance(params,dict)
             and set(params) == {'runtimeSha','generation','pointerSha256','nonce'},'source_completion_input')
        need(isinstance(params['runtimeSha'],str) and re.fullmatch(r'[a-f0-9]{40}',params['runtimeSha'])
             and isinstance(params['pointerSha256'],str) and SHA.fullmatch(params['pointerSha256'])
             and isinstance(params['nonce'],str) and re.fullmatch(r'[a-f0-9]{32}',params['nonce']),'source_completion_input')
        expected = reference(params['generation'])
        self.acquire_runtime_lock()
        directory(ROOT);directory(ROOT / 'generations');directory(ROOT / 'operations')
        self.acquire_lock()
        self.runtime = running_runtime()
        need(self.runtime['release'] == params['runtimeSha'],'source_completion_runtime')
        folder = ROOT / 'generations' / expected['generationId']
        directory(folder)
        manifest_path = folder / 'GENERATION.json'
        before = regular(manifest_path,1024 ** 2)
        manifest_raw = manifest_path.read_bytes()
        after = regular(manifest_path,1024 ** 2)
        need(len(manifest_raw) == before.st_size and sha(manifest_raw) == expected['manifestSha256']
             and (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns) ==
                 (after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns),'source_completion_manifest')
        manifest = json.loads(manifest_raw)
        need(manifest.get('version') == 1 and manifest.get('kind') == 'georgia-local-generation-v1'
             and manifest.get('market') == 'georgia' and manifest.get('minimumYear') == 2015
             and manifest.get('generationId') == expected['generationId'],'source_completion_manifest')
        source = manifest.get('source')
        need(isinstance(source,dict) and source.get('market') == 'georgia','source_completion_source')
        raw = json.dumps(source,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode('utf-8')
        descriptor = manifest.get('files',{}).get('source')
        need(isinstance(descriptor,dict) and set(descriptor) == {'name','bytes','sha256'}
             and descriptor['name'] == 'SOURCE.json' and type(descriptor['bytes']) is int
             and descriptor['bytes'] == len(raw) and descriptor['sha256'] == sha(raw),'source_completion_descriptor')
        descriptors = {}
        for name in COMMON_FILES:
            rows = ([{'name':name,'bytes':regular(manifest_path).st_size,'sha256':expected['manifestSha256']}]
                    if name == 'GENERATION.json' else
                    [row for row in manifest.get('files',{}).values() if isinstance(row,dict) and row.get('name') == name])
            need(len(rows) == 1 and set(rows[0]) == {'name','bytes','sha256'}
                 and type(rows[0]['bytes']) is int and (rows[0]['bytes'] > 0 or name == 'DISPOSITIONS.ndjson' and rows[0]['bytes'] == 0)
                 and isinstance(rows[0]['sha256'],str) and SHA.fullmatch(rows[0]['sha256']),'source_completion_files')
            descriptors[name] = rows[0]
        journal_path = ROOT / 'operations' / (params['nonce'] + '.json')
        regular(journal_path,1024 ** 2)
        journal_raw = journal_path.read_bytes()
        journal = json.loads(journal_raw)
        old_plan = journal.get('plan',{})
        need(journal.get('version') == 1 and journal.get('kind') == 'georgia-host-operation-v1'
             and journal.get('status') == 'dormant' and journal.get('previous') is None
             and journal.get('previousPointerSha256') is None
             and isinstance(old_plan,dict) and set(old_plan) == {'version','kind','market','runtimeSha','nonce',
                 'generation','previousPointerSha256','files','bootstrap'}
             and old_plan['version'] == 1 and old_plan['kind'] == 'georgia-data-install-v1'
             and old_plan['market'] == 'georgia' and old_plan['runtimeSha'] == params['runtimeSha']
             and old_plan['nonce'] == params['nonce'] and old_plan['generation'] == expected
             and old_plan['previousPointerSha256'] is None and old_plan['bootstrap'] is True
             and isinstance(old_plan['files'],list),'source_completion_journal')
        journal_files = {row.get('name'):row for row in old_plan['files'] if isinstance(row,dict)}
        need(len(journal_files) == len(old_plan['files']) and set(journal_files) in (COMMON_FILES,FILES)
             and all(journal_files.get(name) == row for name,row in descriptors.items())
             and ('SOURCE.json' not in journal_files or journal_files['SOURCE.json'] == descriptor),'source_completion_journal')
        original = {}
        for name,row in descriptors.items():
            info = regular(folder / name)
            need(info.st_size == row['bytes'] and file_sha(folder / name) == row['sha256'],'source_completion_existing_file')
            original[name] = (info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns)
        journal_identity = regular(journal_path)
        journal_pin = (journal_identity.st_dev,journal_identity.st_ino,journal_identity.st_size,
                       journal_identity.st_mtime_ns,journal_identity.st_ctime_ns)
        target = folder / 'SOURCE.json'
        temporary = ROOT / 'operations' / ('.source-' + expected['generationId'] + '-' + params['nonce'])

        def authority():
            value,digest = read_pointer()
            need(digest == params['pointerSha256'] and value is not None and value['current'] == expected
                 and value['rollback'] is None,'source_completion_pointer')
            need(running_runtime() == self.runtime,'source_completion_runtime')
            self.assert_dormant()
            need({file.name for file in folder.iterdir()} in (COMMON_FILES,FILES),'source_completion_file_set')
            for name,pin in original.items():
                info = regular(folder / name)
                need((info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns) == pin
                     and file_sha(folder / name) == descriptors[name]['sha256'],'source_completion_existing_changed')
            info = regular(journal_path)
            need((info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns) == journal_pin
                 and journal_path.read_bytes() == journal_raw,'source_completion_journal_changed')

        authority()
        # A crash after the no-replace link can leave the one known temporary
        # hardlink. Remove it only when both names refer to the exact saved file.
        if temporary.exists() or temporary.is_symlink():
            info = temporary.lstat()
            need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077
                 and info.st_nlink in (1,2),'source_completion_temporary')
            partial = temporary.read_bytes()
            need(len(partial) <= len(raw) and raw.startswith(partial),'source_completion_temporary')
            temporary_pin = (info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns,info.st_nlink)
            if info.st_nlink == 2:
                other = target.lstat()
                need(stat.S_ISREG(other.st_mode) and other.st_uid == 0 and other.st_nlink == 2
                     and (other.st_dev,other.st_ino) == (info.st_dev,info.st_ino)
                     and partial == raw,'source_completion_temporary_link')
            else:
                need(not target.exists() and not target.is_symlink(),'source_completion_temporary_target')
            authority()
            info = temporary.lstat()
            need((info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns,info.st_nlink) == temporary_pin
                 and temporary.read_bytes() == partial,'source_completion_temporary_changed')
            temporary.unlink();sync_directory(temporary.parent)
        if target.exists() or target.is_symlink():
            info = regular(target)
            need(not info.st_mode & 0o077 and info.st_size == descriptor['bytes'] and file_sha(target) == descriptor['sha256'],
                 'source_completion_existing_source')
            authority()
            return {'version':1,'kind':'georgia-bootstrap-source-completion-v1','generation':expected,
                    'pointerSha256':params['pointerSha256'],'verified':True,'added':False,'alreadyPresent':True,
                    'bytes':len(raw),'sha256':descriptor['sha256']}
        need(set(journal_files) == COMMON_FILES,'source_completion_missing_new_source')
        fd = os.open(temporary,os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,0o600)
        with os.fdopen(fd,'wb') as stream:
            stream.write(raw);stream.flush();os.fsync(stream.fileno())
        temporary.chmod(0o400)
        need(regular(temporary).st_size == len(raw) and file_sha(temporary) == descriptor['sha256'],'source_completion_staged')
        authority()
        info = regular(temporary)
        temporary_pin = (info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns)
        need(info.st_size == len(raw) and file_sha(temporary) == descriptor['sha256'],'source_completion_staged')
        # link is atomic and refuses an existing destination; never replace a
        # SOURCE supplied by another writer, even if it appeared after the check.
        os.link(temporary,target,follow_symlinks=False)
        sync_directory(folder)
        staged,linked = temporary.lstat(),target.lstat()
        need(stat.S_ISREG(staged.st_mode) and stat.S_ISREG(linked.st_mode)
             and staged.st_uid == linked.st_uid == 0 and staged.st_nlink == linked.st_nlink == 2
             and (staged.st_dev,staged.st_ino,staged.st_size,staged.st_mtime_ns) == temporary_pin[:4]
             and (linked.st_dev,linked.st_ino) == temporary_pin[:2]
             and temporary.read_bytes() == raw and target.read_bytes() == raw,'source_completion_link_readback')
        temporary.unlink();sync_directory(temporary.parent)
        need(regular(target).st_size == len(raw) and file_sha(target) == descriptor['sha256'],'source_completion_readback')
        authority()
        return {'version':1,'kind':'georgia-bootstrap-source-completion-v1','generation':expected,
                'pointerSha256':params['pointerSha256'],'verified':True,'added':True,'alreadyPresent':False,
                'bytes':len(raw),'sha256':descriptor['sha256']}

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
        result,headers = http_json(runtime['port'],API_TARGET)
        prepared = result.get(PREPARED_KEY) or {}
        need(result.get('ok') is True and type(result.get('total')) is int and result['total'] == served_rows(expected)
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-' + MARKET + '-generation') == expected['generationId']
             and headers.get('x-avtocena-' + MARKET + '-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == digest and running_runtime() == runtime,'verification_changed')
        return {'version':1,'kind':MARKET + '-data-verification-v1','market':MARKET,'runtimeSha':runtime['release'],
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
        # A prior retirement may have removed the final manifest and then lost
        # its rmdir acknowledgement. No file remains to attest or destroy. The
        # exact pointer, current/rollback, reader and exclusive-lock guards above
        # still apply; repeat observations before removing only this empty dir.
        # Its mtime was changed by those unlinks, so the file-retirement grace
        # must not turn this empty-directory recovery into a permanent failure.
        if not list(folder.iterdir()):
            need(target['generationId'] not in pinned_generations(),'retire_reader_pinned')
            need(read_pointer()[1] == digest,'retire_pointer_changed')
            folder.rmdir()
            sync_directory(folder.parent)
            need(not folder.exists(),'retire_not_confirmed')
            return {'removed':True,'alreadyAbsent':False,'generation':target,'removedBytes':0}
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

    def init(self, value):
        need(self.plan is None,'sequence')
        plan = validate_plan(value)
        if plan['bootstrap']:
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
        need(not plan['bootstrap'] or previous is None,'bootstrap_existing')
        self.plan,self.previous,self.previous_sha = plan,previous,previous_sha
        if plan['bootstrap']:
            self.assert_dormant()
        self.destination = ROOT / 'generations' / plan['generation']['generationId']
        need(not self.destination.is_symlink(),'generation_symlink')
        self.staging = ROOT / 'generations' / ('.stage-' + plan['nonce'])
        self.journal = ROOT / 'operations' / (plan['nonce'] + '.json')
        if self.journal.exists():
            regular(self.journal,1024 ** 2)
            prior = json.loads(self.journal.read_bytes())
            journal_plan = prior.get('plan')
            same_plan = journal_plan == plan
            # Resume an unpublished transfer on its exact reviewed successor
            # only. The live runtime was checked under lock. All other fields,
            # including nonce and file hashes, must match the original journal.
            predecessor = {JAPAN_NATIONAL_INITIAL_RUNTIME:CATALOG_IDENTITY_RUNTIME,
                           JAPAN_NATIONAL_RUNTIME:JAPAN_NATIONAL_INITIAL_RUNTIME,
                           JAPAN_NATIONAL_SUCCESSOR_RUNTIME:JAPAN_NATIONAL_RUNTIME,
                           CATALOG_SEARCH_RUNTIME:JAPAN_ACCEPTED_RUNTIME,JAPAN_RECOVERY_RUNTIME:JAPAN_ACCEPTED_RUNTIME,JAPAN_ACCEPTED_RUNTIME:JAPAN_FIRST_RESULTS_RUNTIME,JAPAN_FIRST_RESULTS_RUNTIME:JAPAN_LIFECYCLE_RUNTIME,JAPAN_LIFECYCLE_RUNTIME:JAPAN_NATIONAL_SUCCESSOR_RUNTIME}.get(plan['runtimeSha'])
            if (not same_plan and not plan['bootstrap'] and previous is not None
                    and prior.get('status') in ('staging','prepared') and predecessor is not None):
                expected = dict(plan,runtimeSha=predecessor)
                same_plan = validate_plan(journal_plan) == expected
            same_previous = (prior.get('version') == 1 and prior.get('kind') == MARKET + '-host-operation-v1'
                and same_plan and prior.get('previous') == previous and prior.get('previousPointerSha256') == previous_sha)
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
        if not self.ready:
            for row in plan['files']:
                if row['bytes'] == 0:
                    target = self.staging / row['name']
                    if not target.exists():
                        fd = os.open(target,os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,0o400)
                        os.fsync(fd)
                        os.close(fd)
                    need(file_sha(target) == row['sha256'],'empty_file_hash')
                    self.offsets[row['name']] = 0
        usage = os.statvfs(ROOT)
        total = sum(row['bytes'] for row in plan['files'])
        # Existing complete files were just hash-verified and need no second
        # allocation. Incomplete staging files were reset above and must be
        # uploaded from zero; retain the same fixed reserve in either case.
        remaining = sum(row['bytes'] - self.offsets.get(row['name'],0) for row in plan['files'])
        need(usage.f_bavail * usage.f_frsize >= remaining + RESERVE,'disk_space')
        self.save('staging')
        return {'version':1,'kind':MARKET + '-data-stage-ready-v1','nonce':plan['nonce'],
                'generation':plan['generation'],'bytes':total,'remainingUploadBytes':remaining,
                'availableDiskBytes':usage.f_bavail * usage.f_frsize,
                'ready':self.ready,'received':self.offsets}

    def save(self,status):
        return atomic_json(self.journal,{'version':1,'kind':MARKET + '-host-operation-v1',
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
        need(manifest.get('version') == 1 and manifest.get('kind') == MARKET + '-local-generation-v1'
             and manifest.get('market') == MARKET and 'minimumYear' in manifest and manifest['minimumYear'] == MINIMUM_YEAR
             and manifest.get('generationId') == self.plan['generation']['generationId'],'manifest')
        need(type(manifest.get('rows')) is int and manifest['rows'] >= 0
             and type(manifest.get('sourceRows')) is int and manifest['sourceRows'] >= manifest['rows'],'manifest_rows')
        for row in self.plan['files']:
            if row['name'] != 'GENERATION.json':
                descriptors = [file for file in manifest.get('files',{}).values() if file.get('name') == row['name']]
                need(descriptors == [row],'manifest_file_binding')
        for name in ['query.sqlite','details.sqlite']:
            database = sqlite3.connect('file:' + str(self.staging / name) + '?mode=ro&immutable=1',uri=True)
            try:
                need(database.execute('PRAGMA quick_check').fetchone() == ('ok',),'database_integrity')
                table,expected_count = ('cards',manifest['rows']) if name == 'query.sqlite' else ('offers',manifest['sourceRows'])
                need(database.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0] == expected_count,'database_rows')
            finally:
                database.close()
        need(read_pointer()[1] == self.previous_sha,'pointer_changed')
        need(running_runtime() == self.runtime,'runtime_changed')
        os.rename(self.staging,self.destination)
        sync_directory(self.destination.parent)
        self.ready = True
        self.save('prepared')
        return {'version':1,'kind':MARKET + '-data-prepared-v1','generation':self.plan['generation'],'verified':True}

    def publish(self):
        need(self.ready and not self.published,'sequence')
        need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        if self.plan['bootstrap']:
            self.assert_dormant()
            need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        self.next = pointer({'version':1,'kind':MARKET + '-local-accepted-v1','market':MARKET,
                             'current':self.plan['generation'],
                             'rollback':None if self.plan['bootstrap'] or self.previous is None else self.previous['current']})
        self.next_sha = atomic_json(ROOT / 'accepted.json',self.next,self.plan['nonce'])
        self.published = True
        self.save('dormant' if self.plan['bootstrap'] else 'published_unconfirmed')
        return {'version':1,'kind':MARKET + '-data-published-v1','generation':self.plan['generation'],
                'pointerSha256':self.next_sha,'bootstrap':self.plan['bootstrap']}

    def verify(self):
        need(self.published and not self.plan['bootstrap'],'sequence')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        value,headers = http_json(self.runtime['port'],API_TARGET)
        prepared = value.get(PREPARED_KEY) or {}
        expected = self.plan['generation']
        need(value.get('ok') is True and type(value.get('total')) is int and value['total'] == served_rows(expected)
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-' + MARKET + '-generation') == expected['generationId']
             and headers.get('x-avtocena-' + MARKET + '-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        self.save('verified')
        return {'version':1,'kind':MARKET + '-data-verification-v1','market':MARKET,'runtimeSha':self.runtime['release'],
                'generationId':expected['generationId'],'manifestSha256':expected['manifestSha256'],
                'nonce':self.plan['nonce'],'pointerSha256':self.next_sha,'total':value['total'],'verified':True,
                'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}

    def rollback(self):
        need(self.published and read_pointer()[1] == self.next_sha,'rollback_changed')
        if self.plan['bootstrap']:
            need(running_runtime() == self.runtime,'rollback_runtime_changed')
            self.assert_dormant()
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

def main():
    session = Session()
    print(json.dumps({'version':1,'kind':'parser-host-ready-v1','market':MARKET}),flush=True)
    sequence = 0
    try:
        for raw in sys.stdin.buffer:
            need(len(raw) <= 1024 ** 2,'input_size')
            request = json.loads(raw)
            need(set(request) == {'id','method','params'} and request['id'] == sequence + 1,'protocol')
            sequence += 1
            method,params = request['method'],request['params']
            need(method in {'init','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close','complete_bootstrap_source'},'method')
            result = getattr(session,method)(params) if method in {'init','upload','observe','verify_reference','retire','complete_bootstrap_source'} else getattr(session,method)()
            print(json.dumps({'id':sequence,'ok':True,'result':result},separators=(',',':')),flush=True)
            if method == 'close':
                return
    except BaseException as error:
        code = str(error)
        if not re.fullmatch(r'parser_host_[a-z0-9_]+',code):
            code = 'parser_host_failed'
        print(json.dumps({'id':sequence,'ok':False,'error':code}),flush=True)
        raise SystemExit(1)
    finally:
        session.close()

if __name__ == '__main__':
    main()
