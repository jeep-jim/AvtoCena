"""Independent Korea data mirror. No container, nginx or other-market writes.

Only the controller's authenticated SSH stream supplies immutable files. The
local pointer is compared, atomically replaced and checked against the running
application. First preparation is dormant until the exact Korea code release.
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

ROOT = Path('/opt/avtocena/catalog-korea')
CONFIG = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
LOCK = Path('/run/lock/avtocena-korea-generation.lock')
RUNTIME_LOCK = Path('/run/lock/avtocena-runtime-change.lock')
# Exact reviewed UAE serving successor; historical single-runtime observations
# retain their original contract and Korea pricing remains on a230.
KOREA_REVIEWED_SERVING_PAIR = ('a2305966a5144be2aa3410a3826520bc63b785d4', '1d5bb7455c162a65bf06e1b20f392122badfad66')
# Green B is a direct successor of 1d with the accepted Korea SQL reader,
# query semantics and pricing worker byte-identical. a230 remains pricing.
KOREA_REVIEWED_GREEN_SERVING_CHAIN = ('a2305966a5144be2aa3410a3826520bc63b785d4', '1d5bb7455c162a65bf06e1b20f392122badfad66', 'b638952e1c32255b2aa44999894c4712532cdafb')
KOREA_REVIEWED_GEORGIA_SERVING_CHAIN = KOREA_REVIEWED_GREEN_SERVING_CHAIN + ('21abbc5081cfda6175d237fd3a3b11c0d6b7194b',)
KOREA_REVIEWED_PRESENTATION_SERVING_CHAIN = KOREA_REVIEWED_GEORGIA_SERVING_CHAIN + ('c57909c8456dfd81ce7175f9e7bf59d4190bf2f3',)
KOREA_REVIEWED_UI_SERVING_CHAIN = KOREA_REVIEWED_PRESENTATION_SERVING_CHAIN + ('6e493dd3c8ddf86dc44904391ca69cd9454d39c5',)
KOREA_REVIEWED_FILTER_SERVING_CHAIN = KOREA_REVIEWED_UI_SERVING_CHAIN + ('4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e',)
# Japan directly preserves the C7 chain. A missing exact pin admits nothing.
JAPAN_SHARED_LINKS_RUNTIME = 'eaf038b01410a29b6f209473ce8eec7b06fd3130'
KOREA_REVIEWED_JAPAN_SERVING_CHAIN = KOREA_REVIEWED_FILTER_SERVING_CHAIN + (JAPAN_SHARED_LINKS_RUNTIME,)
GEORGIA_RECOMMENDATIONS_RUNTIME = 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93'
KOREA_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_SERVING_CHAIN + (GEORGIA_RECOMMENDATIONS_RUNTIME,)
# Bind only after the exact recommendations predecessor is actually accepted.
JAPAN_DRIVE_RUNTIME = '8f04ee098658b4c0930f3c47e69a23040a8af462'
KOREA_REVIEWED_JAPAN_DRIVE_SERVING_CHAIN = KOREA_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN + (JAPAN_DRIVE_RUNTIME,)
JAPAN_DRIVE_COUNT_RUNTIME = 'cddbf8b56612f71b4a18f55417adde16704109ad'
KOREA_REVIEWED_JAPAN_DRIVE_COUNT_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_SERVING_CHAIN + (JAPAN_DRIVE_COUNT_RUNTIME,)
# Exact reviewed page-fill child; all earlier chain members remain required.
JAPAN_DRIVE_PAGE_FILL_RUNTIME = '69cdca83705f61b76d8a11062b68b2cba996a710'
KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_COUNT_SERVING_CHAIN + (JAPAN_DRIVE_PAGE_FILL_RUNTIME,)
EUROPE_LOCAL_RUNTIME = 'd507e2cf1b5821d47497023e79150a45ea57a8af'
KOREA_REVIEWED_EUROPE_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_COUNT_SERVING_CHAIN + (EUROPE_LOCAL_RUNTIME,)
JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME = '5750359b0f5b04584f96d239fce4158cd2a4a863'
KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN = KOREA_REVIEWED_EUROPE_SERVING_CHAIN + (JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME,)
# Frozen separately for the exact model-search child of accepted Europe.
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
KOREA_REVIEWED_MODEL_SEARCH_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_RUNTIME,)
KOREA_REVIEWED_CATALOG_RECOVERY_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (CATALOG_RECOVERY_RUNTIME,)
KOREA_REVIEWED_CATALOG_RAIL_SERVING_CHAIN = KOREA_REVIEWED_CATALOG_RECOVERY_SERVING_CHAIN + (CATALOG_RAIL_RUNTIME,)
KOREA_REVIEWED_CATALOG_BRAND_MODEL_SERVING_CHAIN = KOREA_REVIEWED_CATALOG_RAIL_SERVING_CHAIN + (CATALOG_BRAND_MODEL_RUNTIME,)
KOREA_REVIEWED_CATALOG_AWD_SERVING_CHAIN = KOREA_REVIEWED_CATALOG_BRAND_MODEL_SERVING_CHAIN + (CATALOG_AWD_RUNTIME,)
KOREA_REVIEWED_JAPAN_DRIVE_SPEED_SERVING_CHAIN = KOREA_REVIEWED_CATALOG_AWD_SERVING_CHAIN + (JAPAN_DRIVE_SPEED_RUNTIME,)
KOREA_REVIEWED_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_SPEED_SERVING_CHAIN + (JAPAN_DRIVE_COMPLETE_RUNTIME,)
KOREA_REVIEWED_CATALOG_IDENTITY_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN + (CATALOG_IDENTITY_RUNTIME,)
KOREA_REVIEWED_JAPAN_NATIONAL_INITIAL_SERVING_CHAIN = KOREA_REVIEWED_CATALOG_IDENTITY_SERVING_CHAIN + (JAPAN_NATIONAL_INITIAL_RUNTIME,)
KOREA_REVIEWED_JAPAN_NATIONAL_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_NATIONAL_INITIAL_SERVING_CHAIN + (JAPAN_NATIONAL_RUNTIME,)
KOREA_REVIEWED_JAPAN_NATIONAL_SUCCESSOR_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_NATIONAL_SERVING_CHAIN + (JAPAN_NATIONAL_SUCCESSOR_RUNTIME,)
KOREA_REVIEWED_JAPAN_LIFECYCLE_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_NATIONAL_SUCCESSOR_SERVING_CHAIN + (JAPAN_LIFECYCLE_RUNTIME,)
KOREA_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_LIFECYCLE_SERVING_CHAIN + (JAPAN_FIRST_RESULTS_RUNTIME,)
KOREA_REVIEWED_MODEL_SEARCH_SPEED_SERVING_CHAIN = KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN + (EUROPE_MODEL_SEARCH_SPEED_RUNTIME,)
GEORGIA_GALLERY_RUNTIME = '41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3'
KOREA_REVIEWED_GALLERY_SERVING_CHAIN = KOREA_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN + (GEORGIA_GALLERY_RUNTIME,)
FILES = {'GENERATION.json','details.sqlite','query.sqlite','reports.sqlite',
         'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'}
REQUIRED = FILES - {'DISPOSITIONS.ndjson'}
SHA = re.compile(r'[a-f0-9]{64}')
GEN = re.compile(r'gen_korea_[1-9]\d{0,19}_[1-9]\d{0,5}')
RESERVE = 2 * 1024 ** 3
CHUNK = 4 * 1024 ** 2

def need(value, code):
    if not value:
        raise RuntimeError('korea_host_' + code)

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
         value['version'] == 1 and value['kind'] == 'korea-local-accepted-v1' and value['market'] == 'korea', 'pointer')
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

def http_json(port, target):
    # The first read of a newly published index may still be warming up.
    # Only repeat the loopback GET. Invalid data and HTTP status fail immediately.
    if target in ('/api/catalog/search?market=korea&page=1&pageSize=1', '/api/health'):
        try:
            return read_local_json(port, target)
        except (TimeoutError, ConnectionResetError, http.client.RemoteDisconnected):
            pass
    return read_local_json(port, target)

def read_local_json(port, target):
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
    need(isinstance(value,dict) and set(value) in (fields,fields | {'supersededBootstrap'}),'plan_fields')
    need(value['version'] == 1 and value['kind'] == 'korea-data-install-v1' and value['market'] == 'korea'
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
        for name in ('details.sqlite','query.sqlite','reports.sqlite'):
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
        need(not any(item.split('=',1)[0] == 'CATALOG_KOREA_LOCAL_ROOT' for item in entries)
             and not any(row.get('Destination') == '/run/avtocena-korea-catalog'
                 or row.get('Source') == str(ROOT) or str(row.get('Source','')).startswith(str(ROOT) + '/')
                 for row in mounts),'supersede_live_runtime')
        protected = {self.plan['generation']['generationId'],self.plan['supersededBootstrap']['generationId']}
        need(not protected.intersection(pinned_generations()),'supersede_reader_pinned')

    def observe(self,params):
        if set(params) == {'runtimeShas'}:
            # Only compiled reviewed chains are accepted, in their exact order.
            # This observes a serving runtime, never selects a pricing context.
            gallery = isinstance(GEORGIA_GALLERY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',GEORGIA_GALLERY_RUNTIME) and params['runtimeShas'] == list(KOREA_REVIEWED_GALLERY_SERVING_CHAIN)
            drive_count = isinstance(JAPAN_DRIVE_COUNT_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_COUNT_RUNTIME) and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_COUNT_SERVING_CHAIN)
            model_search = isinstance(EUROPE_MODEL_SEARCH_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_RUNTIME) and EUROPE_MODEL_SEARCH_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_MODEL_SEARCH_SERVING_CHAIN)
            japan_national_initial = isinstance(JAPAN_NATIONAL_INITIAL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_INITIAL_RUNTIME) and JAPAN_NATIONAL_INITIAL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_NATIONAL_INITIAL_SERVING_CHAIN)
            japan_national = isinstance(JAPAN_NATIONAL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME) and JAPAN_NATIONAL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_NATIONAL_SERVING_CHAIN)
            japan_national_successor = isinstance(JAPAN_NATIONAL_SUCCESSOR_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_SUCCESSOR_RUNTIME) and JAPAN_NATIONAL_SUCCESSOR_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_NATIONAL_SUCCESSOR_SERVING_CHAIN)
            accepted_chain = KOREA_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN + (JAPAN_ACCEPTED_RUNTIME,)
            recovery_chain = accepted_chain + (JAPAN_RECOVERY_RUNTIME,)
            japan_accepted = params['runtimeShas'] == list(accepted_chain)
            japan_recovery = params['runtimeShas'] == list(recovery_chain)
            japan_first_results = isinstance(JAPAN_FIRST_RESULTS_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_FIRST_RESULTS_RUNTIME) and JAPAN_FIRST_RESULTS_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN)
            japan_lifecycle = isinstance(JAPAN_LIFECYCLE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_LIFECYCLE_RUNTIME) and JAPAN_LIFECYCLE_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_LIFECYCLE_SERVING_CHAIN)
            catalog_identity = isinstance(CATALOG_IDENTITY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_IDENTITY_RUNTIME) and CATALOG_IDENTITY_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_CATALOG_IDENTITY_SERVING_CHAIN)
            japan_drive_complete = isinstance(JAPAN_DRIVE_COMPLETE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_COMPLETE_RUNTIME) and JAPAN_DRIVE_COMPLETE_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN)
            japan_drive_speed = isinstance(JAPAN_DRIVE_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_SPEED_RUNTIME) and JAPAN_DRIVE_SPEED_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_SPEED_SERVING_CHAIN)
            catalog_awd = isinstance(CATALOG_AWD_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_AWD_RUNTIME) and CATALOG_AWD_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_CATALOG_AWD_SERVING_CHAIN)
            catalog_brand_model = isinstance(CATALOG_BRAND_MODEL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_BRAND_MODEL_RUNTIME) and CATALOG_BRAND_MODEL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_CATALOG_BRAND_MODEL_SERVING_CHAIN)
            catalog_rail = isinstance(CATALOG_RAIL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RAIL_RUNTIME) and CATALOG_RAIL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_CATALOG_RAIL_SERVING_CHAIN)
            catalog_recovery = isinstance(CATALOG_RECOVERY_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',CATALOG_RECOVERY_RUNTIME) and CATALOG_RECOVERY_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_CATALOG_RECOVERY_SERVING_CHAIN)
            model_search_speed = isinstance(EUROPE_MODEL_SEARCH_SPEED_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_MODEL_SEARCH_SPEED_RUNTIME) and EUROPE_MODEL_SEARCH_SPEED_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_MODEL_SEARCH_SPEED_SERVING_CHAIN)
            page_fill_europe = isinstance(JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME) and JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN)
            europe = isinstance(EUROPE_LOCAL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',EUROPE_LOCAL_RUNTIME) and EUROPE_LOCAL_RUNTIME != '0' * 40 and params['runtimeShas'] == list(KOREA_REVIEWED_EUROPE_SERVING_CHAIN)
            drive_page_fill = isinstance(JAPAN_DRIVE_PAGE_FILL_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_PAGE_FILL_RUNTIME) and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN)
            drive = isinstance(JAPAN_DRIVE_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',JAPAN_DRIVE_RUNTIME) and params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_DRIVE_SERVING_CHAIN)
            recommendations = isinstance(GEORGIA_RECOMMENDATIONS_RUNTIME,str) and re.fullmatch(r'[a-f0-9]{40}',GEORGIA_RECOMMENDATIONS_RUNTIME) and params['runtimeShas'] == list(KOREA_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN)
            japan = params['runtimeShas'] == list(KOREA_REVIEWED_JAPAN_SERVING_CHAIN)
            filters = params['runtimeShas'] == list(KOREA_REVIEWED_FILTER_SERVING_CHAIN)
            ui = params['runtimeShas'] == list(KOREA_REVIEWED_UI_SERVING_CHAIN)
            presentation = params['runtimeShas'] == list(KOREA_REVIEWED_PRESENTATION_SERVING_CHAIN)
            georgia = params['runtimeShas'] == list(KOREA_REVIEWED_GEORGIA_SERVING_CHAIN)
            green = params['runtimeShas'] == list(KOREA_REVIEWED_GREEN_SERVING_CHAIN)
            search_chain = recovery_chain + (CATALOG_SEARCH_RUNTIME,)
            search = params['runtimeShas'] == list(search_chain)
            allowed = search_chain if search else recovery_chain if japan_recovery else accepted_chain if japan_accepted else KOREA_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN if japan_first_results else KOREA_REVIEWED_JAPAN_LIFECYCLE_SERVING_CHAIN if japan_lifecycle else KOREA_REVIEWED_JAPAN_NATIONAL_SUCCESSOR_SERVING_CHAIN if japan_national_successor else KOREA_REVIEWED_JAPAN_NATIONAL_SERVING_CHAIN if japan_national else KOREA_REVIEWED_JAPAN_NATIONAL_INITIAL_SERVING_CHAIN if japan_national_initial else KOREA_REVIEWED_CATALOG_IDENTITY_SERVING_CHAIN if catalog_identity else KOREA_REVIEWED_JAPAN_DRIVE_COMPLETE_SERVING_CHAIN if japan_drive_complete else KOREA_REVIEWED_JAPAN_DRIVE_SPEED_SERVING_CHAIN if japan_drive_speed else KOREA_REVIEWED_CATALOG_AWD_SERVING_CHAIN if catalog_awd else KOREA_REVIEWED_CATALOG_BRAND_MODEL_SERVING_CHAIN if catalog_brand_model else KOREA_REVIEWED_CATALOG_RAIL_SERVING_CHAIN if catalog_rail else KOREA_REVIEWED_CATALOG_RECOVERY_SERVING_CHAIN if catalog_recovery else KOREA_REVIEWED_MODEL_SEARCH_SPEED_SERVING_CHAIN if model_search_speed else KOREA_REVIEWED_MODEL_SEARCH_SERVING_CHAIN if model_search else KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN if page_fill_europe else KOREA_REVIEWED_EUROPE_SERVING_CHAIN if europe else KOREA_REVIEWED_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN if drive_page_fill else KOREA_REVIEWED_JAPAN_DRIVE_COUNT_SERVING_CHAIN if drive_count else KOREA_REVIEWED_GALLERY_SERVING_CHAIN if gallery else KOREA_REVIEWED_JAPAN_DRIVE_SERVING_CHAIN if drive else KOREA_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN if recommendations else KOREA_REVIEWED_JAPAN_SERVING_CHAIN if japan else KOREA_REVIEWED_FILTER_SERVING_CHAIN if filters else KOREA_REVIEWED_UI_SERVING_CHAIN if ui else KOREA_REVIEWED_PRESENTATION_SERVING_CHAIN if presentation else KOREA_REVIEWED_GEORGIA_SERVING_CHAIN if georgia else KOREA_REVIEWED_GREEN_SERVING_CHAIN if green else KOREA_REVIEWED_SERVING_PAIR
            count = 28 if search else 27 if japan_recovery else 26 if japan_accepted else 25 if japan_first_results else 24 if japan_lifecycle else 23 if japan_national_successor else 22 if japan_national else 21 if japan_national_initial else 20 if catalog_identity else 19 if japan_drive_complete else 18 if japan_drive_speed else 17 if catalog_awd else 16 if catalog_brand_model else 15 if catalog_rail else 14 if catalog_recovery else 14 if model_search_speed else 14 if model_search else 13 if page_fill_europe else 12 if europe else 12 if drive_page_fill else 11 if drive_count else 10 if gallery else 10 if drive else 9 if recommendations else 8 if japan else 7 if filters else 6 if ui else 5 if presentation else 4 if georgia else 3 if green else 2
            need(len(allowed) == count and len(set(allowed)) == count
                 and all(isinstance(value,str) and re.fullmatch(r'[a-f0-9]{40}',value) for value in allowed)
                 and params['runtimeShas'] == list(allowed),'observe_input')
        else:
            need(set(params) == {'runtimeSha'} and re.fullmatch(r'[a-f0-9]{40}',params['runtimeSha']),'observe_input')
            allowed = (params['runtimeSha'],)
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
        return {'version':1,'kind':'korea-host-observation-v1','runtimeSha':runtime['release'],
                'pointer':value,'pointerSha256':digest}

    def pins(self):
        directory(ROOT)
        return {'version':1,'kind':'korea-reader-pins-v1','generations':pinned_generations()}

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
        result,headers = http_json(runtime['port'],'/api/catalog/search?market=korea&page=1&pageSize=1')
        prepared = result.get('preparedKorea') or {}
        need(result.get('ok') is True and type(result.get('total')) is int and result['total'] > 0
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-korea-generation') == expected['generationId']
             and headers.get('x-avtocena-korea-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == digest and running_runtime() == runtime,'verification_changed')
        return {'version':1,'kind':'korea-data-verification-v1','market':'korea','runtimeSha':runtime['release'],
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

    def init(self, value):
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
        self.journal = ROOT / 'operations' / (plan['nonce'] + '.json')
        if self.journal.exists():
            regular(self.journal,1024 ** 2)
            prior = json.loads(self.journal.read_bytes())
            same_previous = prior.get('plan') == plan and prior.get('previous') == previous and \
                prior.get('previousPointerSha256') == previous_sha
            # A rollback can restore the exact previous pointer and then lose
            # its journal acknowledgement. Only that same pointer/plan and the
            # fully verified immutable candidate can resume. An unknown or
            # third pointer was already refused before any staging operation.
            restored_before_journal = self.ready and prior.get('status') in ('dormant','published_unconfirmed','verified')
            need(same_previous and (prior.get('status') in ('staging','prepared','rolled_back')
                 or restored_before_journal),'journal_changed')
        self.save('staging')
        return {'version':1,'kind':'korea-data-stage-ready-v1','nonce':plan['nonce'],
                'generation':plan['generation'],'bytes':total,'remainingUploadBytes':remaining,
                'availableDiskBytes':usage.f_bavail * usage.f_frsize,
                'ready':self.ready,'received':self.offsets}

    def save(self,status):
        return atomic_json(self.journal,{'version':1,'kind':'korea-host-operation-v1',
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
        need(manifest.get('version') == 1 and manifest.get('kind') == 'korea-local-generation-v1'
             and manifest.get('market') == 'korea' and manifest.get('minimumYear') == 2015
             and manifest.get('generationId') == self.plan['generation']['generationId'],'manifest')
        for name in ['query.sqlite','details.sqlite','reports.sqlite']:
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
        return {'version':1,'kind':'korea-data-prepared-v1','generation':self.plan['generation'],'verified':True}

    def publish(self):
        need(self.ready and not self.published,'sequence')
        need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        if 'supersededBootstrap' in self.plan:
            self.assert_dormant_supersession()
            need(read_pointer()[1] == self.previous_sha and running_runtime() == self.runtime,'publication_changed')
        self.next = pointer({'version':1,'kind':'korea-local-accepted-v1','market':'korea',
                             'current':self.plan['generation'],
                             'rollback':None if self.plan['bootstrap'] or self.previous is None else self.previous['current']})
        self.next_sha = atomic_json(ROOT / 'accepted.json',self.next,self.plan['nonce'])
        self.published = True
        self.save('dormant' if self.plan['bootstrap'] else 'published_unconfirmed')
        return {'version':1,'kind':'korea-data-published-v1','generation':self.plan['generation'],
                'pointerSha256':self.next_sha,'bootstrap':self.plan['bootstrap']}

    def verify(self):
        need(self.published and not self.plan['bootstrap'],'sequence')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        value,headers = http_json(self.runtime['port'],'/api/catalog/search?market=korea&page=1&pageSize=1')
        prepared = value.get('preparedKorea') or {}
        expected = self.plan['generation']
        need(value.get('ok') is True and type(value.get('total')) is int and value['total'] > 0
             and prepared.get('generationId') == expected['generationId'] and prepared.get('manifestSha256') == expected['manifestSha256']
             and headers.get('x-avtocena-korea-generation') == expected['generationId']
             and headers.get('x-avtocena-korea-manifest') == expected['manifestSha256'],'served_generation')
        need(read_pointer()[1] == self.next_sha and running_runtime() == self.runtime,'verification_changed')
        self.save('verified')
        return {'version':1,'kind':'korea-data-verification-v1','market':'korea','runtimeSha':self.runtime['release'],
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

def safe_host_failure(method, error):
    # Expose only fixed operation and error categories. Never include provider payloads or paths.
    if isinstance(error, RuntimeError) and re.fullmatch(r'korea_host_[a-z0-9_]+', str(error)):
        return str(error)
    if method not in ('init','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close'):
        method = 'protocol'
    categories = ((TimeoutError,'timeout'), (ConnectionError,'connection'), (sqlite3.Error,'sqlite'),
                  (PermissionError,'permission'), (FileNotFoundError,'missing'), (OSError,'io'),
                  (ValueError,'invalid'), (http.client.HTTPException,'http'))
    reason = next((label for kind, label in categories if isinstance(error, kind)), 'unexpected')
    return 'korea_host_' + method + '_' + reason

def main():
    session = Session()
    print(json.dumps({'version':1,'kind':'korea-host-ready-v1'}),flush=True)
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
            need(method in {'init','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close'},'method')
            result = getattr(session,method)(params) if method in {'init','upload','observe','verify_reference','retire'} else getattr(session,method)()
            print(json.dumps({'id':sequence,'ok':True,'result':result},separators=(',',':')),flush=True)
            if method == 'close':
                return
    except BaseException as error:
        code = safe_host_failure(method, error)
        print(json.dumps({'id':sequence,'ok':False,'error':code}),flush=True)
        raise SystemExit(1)
    finally:
        session.close()

if __name__ == '__main__':
    main()
