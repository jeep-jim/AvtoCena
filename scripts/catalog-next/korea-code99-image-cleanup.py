#!/usr/bin/env python3
"""One pinned historical code99 image; no file, source, container or volume deletion."""
import base64
import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import stat
import sys
import time
import types

CURRENT = 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
ROLLBACK = '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622'
GENERATION = 'gen_china_46910850542_1'
MANIFEST = '74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6'
LATEST_CANDIDATE_IMAGE_ID = 'sha256:45064a9f89712c4ba4145f4c28deba4bb5261a458d376dea957b6e3dee35d872'
LATEST_ROLLBACK_SHA256 = '8ea957ca0f577e787dffae92b16580b9eb65842c072b1066acd98c7e58962d95'
INVENTORY_RUN_ID = 47390910897
INVENTORY_REPORT_SHA256 = 'a58cc46e9f2a75228e6b6a00dd74af5239f27864056a121a9122df6c911d5507'
INVENTORY_RAW_SHA256 = 'f74f168e2840cbbcce4545118259013f851b1b4b637d0b46c7f13050692d4dfd'
HOST_SOURCE_SHA256 = '6b7deffcbf3fe86faa039d8e235e9a3c5595ea7585beb777322e47d28252a36d'
POLICY_SOURCE_SHA256 = 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366'
TARGETS = [{'attemptHash': 'b9fefd1c5e1e88f9',
  'digestCount': 1,
  'digestsSha256': '2addb84f42008d746b817349be52df64040c647c033a28a8891d061ef5bc9f06',
  'id': 'sha256:68bd5875f534e308be8aec4f8256372660d5d956a7e2a4f4fd2fd1e3b35571b7',
  'proofSha256': {'FAILED_CODE_CLEANUP.json': 'b8fb1f7665508441795867c5fc0b4019466c0c2d59fc360243f1181fe71f32c2',
                  'PLAN.json': '6893a16d432f3d317982a8005e805e77178d24b327694a1a8f89a1cf5d4001be',
                  'ROLLED_BACK.json': 'b78afeb05b5f3e7c62037e3fd706e2d9ebf3e1af1606854fa7827e0f98f7242e'},
  'retainedImageId': 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  'retainedRuntimeSha': 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  'runtimeSha': 'a2305966a5144be2aa3410a3826520bc63b785d4',
  'sizeBytes': 259077346,
  'tagCount': 1,
  'tagsSha256': 'b13173776c9829687e8eff26b81db4c0eccf3a7215ab32d8aec6a7d3d31daa34'}]
CONTAINER_PINS = [{'configurationSha256': '2ae0b6d6c36bb6487f29ce6e6f62885d5c50e714682b5c4c325c9ae9ae4be7ae',
  'id': 'a43ffc6f137cd7cdba97083183ca094e2b0c1b7f93165447c1dd253c07646a48',
  'imageId': 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  'running': True,
  'runtimeSha': 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64'},
 {'configurationSha256': '17fc719b64f3a63ee29e6a8eca6a97e2919c0142276eead35e1b4708a66696a5',
  'id': 'fe0633bfdb476f267582642e2720aba6746c1f1a9379447e0cb10f421fd9ff21',
  'imageId': 'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227',
  'running': True,
  'runtimeSha': '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622'},
 {'configurationSha256': '4eeabbd42092a3fa0c1c19110922f15302ec1b202d4b28a569bf301431bfe56d',
  'id': '2c180485762c286c7e73f983cd0c93a718d9dec5c2f8e442e7ee44c1a51f6729',
  'imageId': 'sha256:7294634293906ae2bb95dd42625111894ef4a736115245a9c1097fbe59c213ba',
  'running': False,
  'runtimeSha': '56d6b94fea70457e0ce2b0820596da9972846b90'},
 {'configurationSha256': 'ab660c0ddc1ab44a4517f88e0599c1dc6a3863d933a252d5f4cf87876af43092',
  'id': '21d2c808c25bad327a6d8ac13891d878aeb67fadce52350dcc6f1433e3f6ca78',
  'imageId': 'sha256:4a055ba772496c7de89594acbbc1c1bc02ac2d2b20050cfad7f637d1f5646dfd',
  'running': False,
  'runtimeSha': '83ff17075e9188dcf227c8752dc064248d5f42e0'}]
OBSERVED_IMAGE_IDS = ['sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227',
 'sha256:349216b80a83a258f9f60fb8b52efb9d0e9d5f7003ef281bf7b02840f25e02a9',
 'sha256:4a055ba772496c7de89594acbbc1c1bc02ac2d2b20050cfad7f637d1f5646dfd',
 'sha256:5a2b257b33deb80b3e81d30764f820cc14db3e06bacf935d07e1ca5c6e8ad3c8',
 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
 'sha256:67b7d640bf530e676668f7bd32cd44bcdbdd41fd01db873b1e776860da04ebcc',
 'sha256:68bd5875f534e308be8aec4f8256372660d5d956a7e2a4f4fd2fd1e3b35571b7',
 'sha256:7294634293906ae2bb95dd42625111894ef4a736115245a9c1097fbe59c213ba',
 'sha256:864996bf09477b19c3939c52605b0459dfc1d17620f766f3f700aead79c99514',
 'sha256:8ae738b860228534707b17eccf40c57163bd5e08c9aee0aa9cea2a2bd9c9fd6a',
 'sha256:93ed4336bd73431ab98e261c078dd3d62d5e5a802940eefa2e055eb7fad55aac',
 'sha256:e36c969dc5a21a1654d738a2fe76c4657cd75ad48ffeff4c87845f67035c6f6f',
 'sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009']
PROTECTED_HISTORY = {'7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622': {'attemptHash': '713e61e23f265cfb',
                                              'imageId': 'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227',
                                              'proofSha256': {'ACCEPTED.json': '96cd7c2ef842e554dd635d19cbe689dd76942a887f28885825fc5a68c3d6d15a',
                                                              'PLAN.json': 'c45604aa8227df2cd0749fc6b67c57b163c7195bbe5b1baae536effe215e984b'}},
 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64': {'attemptHash': '54ba089a3a3e0849',
                                              'imageId': 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
                                              'proofSha256': {'ACCEPTED.json': 'd1e993118272be18b1123d6a71565857c5e8298c1c2eadce76b4035559ba3337',
                                                              'PLAN.json': '582990919b49fd749252cb13cf454d8ab70440d876665060219d6a2457a1de6d'}}}
EXPECTED_PLAN_SHA256 = '4bd914db1c1be0113c8294032ba6850c413ebd42b075957b8096f995be088fd1'

def need(value, code):
    if not value:
        raise RuntimeError('korea_code99_image_cleanup_' + code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def fingerprint(value):
    return sha(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())


def plan_definition():
    return {'inventoryRunId': INVENTORY_RUN_ID, 'inventoryReportSha256': INVENTORY_REPORT_SHA256,
            'inventoryRawSha256': INVENTORY_RAW_SHA256, 'current': CURRENT, 'rollback': ROLLBACK,
            'generationId': GENERATION, 'generationManifestSha256': MANIFEST,
            'latestCandidateImageId': LATEST_CANDIDATE_IMAGE_ID, 'latestRollbackSha256': LATEST_ROLLBACK_SHA256,
            'hostSourceSha256': HOST_SOURCE_SHA256, 'policySourceSha256': POLICY_SOURCE_SHA256,
            'targets': TARGETS, 'containers': CONTAINER_PINS, 'observedImageIds': OBSERVED_IMAGE_IDS,
            'protectedHistory': PROTECTED_HISTORY}

def plan_sha256():
    return fingerprint(plan_definition())


def validate_targets():
    need(plan_sha256() == EXPECTED_PLAN_SHA256 and INVENTORY_RUN_ID == 47390910897
         and len(TARGETS) == 1 and TARGETS[0]['id'] ==
         'sha256:68bd5875f534e308be8aec4f8256372660d5d956a7e2a4f4fd2fd1e3b35571b7', 'fixed_plan')
    target = TARGETS[0]
    need(set(target) == {'id', 'runtimeSha', 'sizeBytes', 'tagCount', 'digestCount', 'tagsSha256',
         'digestsSha256', 'attemptHash', 'proofSha256', 'retainedRuntimeSha', 'retainedImageId'}
         and target['runtimeSha'] == 'a2305966a5144be2aa3410a3826520bc63b785d4'
         and type(target['sizeBytes']) is int and target['sizeBytes'] == 259077346
         and target['tagCount'] == target['digestCount'] == 1
         and all(re.fullmatch(r'[a-f0-9]{64}', target[key]) for key in ('tagsSha256', 'digestsSha256'))
         and re.fullmatch(r'[a-f0-9]{16}', target['attemptHash'])
         and set(target['proofSha256']) == {'PLAN.json', 'ROLLED_BACK.json', 'FAILED_CODE_CLEANUP.json'}
         and all(re.fullmatch(r'[a-f0-9]{64}', value) for value in target['proofSha256'].values())
         and target['retainedRuntimeSha'] == CURRENT and target['retainedImageId'] == PROTECTED_HISTORY[CURRENT]['imageId'],
         'target_identity')
    need(len(CONTAINER_PINS) == 4 and len({row['id'] for row in CONTAINER_PINS}) == 4
         and len(OBSERVED_IMAGE_IDS) == len(set(OBSERVED_IMAGE_IDS)) == 13
         and target['id'] in OBSERVED_IMAGE_IDS and target['id'] != LATEST_CANDIDATE_IMAGE_ID
         and target['id'] not in {row['imageId'] for row in CONTAINER_PINS}
         and set(PROTECTED_HISTORY) == {CURRENT, ROLLBACK}, 'inventory_identity')

def inventory_container_fingerprint(row):
    # Identical projection to the immutable read-only inventory; no private fields are emitted.
    selected = {key: row.get(key) for key in ('Id', 'Name', 'Image', 'Config', 'HostConfig', 'Mounts', 'RestartCount')}
    selected['Mounts'] = sorted(row.get('Mounts') or [], key=lambda value: json.dumps(value, sort_keys=True, separators=(',', ':')))
    selected['state'] = {key: row.get('State', {}).get(key) for key in
                         ('Running', 'Pid', 'StartedAt', 'FinishedAt', 'Paused', 'Restarting', 'Dead')}
    return fingerprint(selected)


def image_fingerprint(row):
    keys = ('Id', 'Created', 'Size', 'Config', 'RootFS', 'Architecture', 'Os', 'Parent', 'Descriptor')
    values = {key: row.get(key) for key in keys}
    values['RepoTags'] = sorted(row.get('RepoTags') or [])
    values['RepoDigests'] = sorted(row.get('RepoDigests') or [])
    return fingerprint(values)


def container_fingerprint(row, host):
    values = {key: row.get(key) for key in ('Id', 'Name', 'Image', 'Config', 'HostConfig', 'Created', 'RestartCount')}
    values['Mounts'] = host.canonical_mounts(row.get('Mounts', []))
    values['State'] = {key: row.get('State', {}).get(key) for key in
                       ('Status', 'Running', 'Paused', 'Restarting', 'Dead', 'Pid', 'ExitCode',
                        'OOMKilled', 'StartedAt', 'FinishedAt')}
    return fingerprint(values)


def referenced_images(value, depth=0):
    need(depth <= 24, 'reference_depth')
    result = set()
    if isinstance(value, dict):
        for encoded, hashed in (('hostReceiptBase64', 'hostReceiptSha256'),
                                ('hostRollbackBase64', 'hostRollbackSha256')):
            if encoded in value:
                need(isinstance(value[encoded], str) and len(value[encoded]) <= 350000
                     and re.fullmatch(r'[a-f0-9]{64}', value.get(hashed, '')), 'reference_proof')
                raw = base64.b64decode(value[encoded], validate=True)
                need(len(raw) <= 256 * 1024 and sha(raw) == value[hashed], 'reference_proof_hash')
                result.update(referenced_images(json.loads(raw), depth + 1))
        for key, child in value.items():
            if key in ('imageId', 'retainedImageId') and isinstance(child, str):
                need(re.fullmatch(r'sha256:[a-f0-9]{64}', child), 'reference_image')
                result.add(child)
            result.update(referenced_images(child, depth + 1))
    elif isinstance(value, list):
        for child in value:
            result.update(referenced_images(child, depth + 1))
    return result


def validate_image(row, expected, protected, policy):
    labels = row.get('Config', {}).get('Labels') or {}
    need(row.get('Id') == expected['id'] and row.get('Size') == expected['sizeBytes']
         and labels.get('org.opencontainers.image.revision') == expected['runtimeSha'], 'image_identity')
    need(labels.get('org.opencontainers.image.source') == 'https://github.com/jeep-jim/AvtoCena'
         and labels.get('avtocena.application') == 'web'
         and row.get('Os') == 'linux' and row.get('Architecture') == 'amd64', 'image_owner')
    need(row['Id'] not in protected and not policy.pinned_image(row), 'protected_image')
    tags, digests = row.get('RepoTags') or [], row.get('RepoDigests') or []
    need(isinstance(tags, list) and isinstance(digests, list)
         and len(tags) == expected['tagCount'] == 1 and len(digests) == expected['digestCount'] == 1
         and isinstance(tags[0], str) and re.fullmatch(r'avtocena-china-runtime:' + expected['runtimeSha'] + r'-[a-f0-9]{12}', tags[0])
         and digests == ['avtocena-china-runtime@' + expected['id']]
         and fingerprint(sorted(tags)) == expected['tagsSha256']
         and fingerprint(sorted(digests)) == expected['digestsSha256'], 'image_aliases')

def read_message():
    raw = sys.stdin.buffer.readline(2 * 1024 * 1024 + 1)
    need(raw.endswith(b'\n') and len(raw) <= 2 * 1024 * 1024, 'input_bound')
    value = json.loads(raw)
    need(isinstance(value, dict), 'input_object')
    return value


def emit(value):
    raw = json.dumps(value, separators=(',', ':'))
    need(len(raw.encode()) <= 65536, 'output_bound')
    print(raw, flush=True)

class Cleanup:
    def __init__(self, host, policy, authority):
        validate_targets()
        self.h, self.policy, self.authority = host, policy, authority
        self.locks, self.removed, self.steps = [], [], []
        self.sequence, self.inflight = 0, False
        try:
            self.check_authority(authority)
            for name in ('avtocena-staging-prepare', 'avtocena-runtime-change'):
                descriptor = os.open('/run/lock/' + name + '.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                self.locks.append(descriptor)
                info = os.fstat(descriptor)
                need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'lock_identity')
                fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.prepare()
        except BaseException:
            self.close()
            raise

    def free(self):
        usage = os.statvfs(self.h.BASE)
        return usage.f_bavail * usage.f_frsize

    def check_authority(self, authority):
        need(isinstance(authority, dict) and set(authority) == {'publicationState', 'lease'}
             and authority == self.authority, 'authority_changed')
        state, intent = self.h.checked_publication_view(authority['publicationState'])
        need(state.get('pending') is None and state['current']['runtimeSha'] == CURRENT
             and state['current']['imageId'] == PROTECTED_HISTORY[CURRENT]['imageId']
             and state['current']['generationId'] == GENERATION and state['current']['generationManifestSha256'] == MANIFEST
             and state.get('rollback', {}).get('runtimeSha') == ROLLBACK
             and state['rollback']['imageId'] == PROTECTED_HISTORY[ROLLBACK]['imageId']
             and state['rollback']['generationId'] == GENERATION and state['rollback']['generationManifestSha256'] == MANIFEST
             and intent is not None and intent.get('status') == 'aborted' and intent.get('transition') == 'code-update'
             and intent.get('candidate', {}).get('runtimeSha') == TARGETS[0]['runtimeSha']
             and intent['candidate'].get('imageId') == LATEST_CANDIDATE_IMAGE_ID
             and intent['candidate'].get('generationId') == GENERATION
             and intent['candidate'].get('generationManifestSha256') == MANIFEST
             and intent.get('resolution', {}).get('kind') == 'rolled_back'
             and intent['resolution'].get('rollbackProof', {}).get('hostRollbackSha256') == LATEST_ROLLBACK_SHA256, 'state')
        previous = self.h.checked_accepted_observation(intent.get('previous'))
        need(state == {**previous, 'revision': previous['revision'] + 2, 'pending': None}, 'resolved_state')
        proof = intent['resolution']['rollbackProof']
        encoded = proof.get('hostRollbackBase64')
        need(isinstance(encoded, str) and len(encoded) <= 350000, 'latest_rollback_proof')
        raw = base64.b64decode(encoded, validate=True)
        need(len(raw) <= 256 * 1024 and sha(raw) == LATEST_ROLLBACK_SHA256, 'latest_rollback_hash')
        outcome = json.loads(raw)
        need(isinstance(outcome, dict) and outcome.get('version') == 1
             and outcome.get('kind') == 'china-host-rollback-v1'
             and outcome.get('release') == TARGETS[0]['runtimeSha']
             and outcome.get('imageId') == LATEST_CANDIDATE_IMAGE_ID
             and outcome.get('nonce') == intent['nonce']
             and outcome.get('retainedRuntimeSha') == CURRENT
             and outcome.get('retainedImageId') == state['current']['imageId']
             and outcome.get('generationId') == GENERATION and outcome.get('generationManifestSha256') == MANIFEST
             and outcome.get('previousAcceptedETag') == intent['previous']['etag']
             and outcome.get('previousAcceptedStateSha256') == intent['previous']['sha256']
             and all(outcome.get(key) is True for key in ('retainedRunning', 'candidateRemoved', 'ingressRestored')),
             'latest_rollback_binding')
        need(TARGETS[0]['id'] not in referenced_images(authority['publicationState']), 'private_reference')
        lease = self.h.checked_observation(authority['lease'])
        expires = datetime.datetime.fromisoformat(lease['expiresAt'].replace('Z', '+00:00'))
        acquired = datetime.datetime.fromisoformat(lease['acquiredAt'].replace('Z', '+00:00'))
        need(lease.get('kind') == 'china-market-lease-v1' and lease.get('market') == 'china'
             and lease.get('status') == 'held' and expires > datetime.datetime.now(datetime.timezone.utc)
             and datetime.timedelta(0) < expires - acquired <= datetime.timedelta(minutes=20), 'lease')
        return state

    def containers(self):
        rows = self.h.docker('GET', '/containers/json?all=1')
        need(isinstance(rows, list) and len(rows) == len(CONTAINER_PINS), 'container_count')
        output = {}
        for item in rows:
            row = self.h.docker('GET', '/containers/' + item['Id'] + '/json')
            need(re.fullmatch(r'[a-f0-9]{64}', row.get('Id', '')) and row['Id'] not in output, 'container_id')
            output[row['Id']] = row
        for pin in CONTAINER_PINS:
            row = output.get(pin['id'])
            need(row is not None and row['Image'] == pin['imageId']
                 and row.get('State', {}).get('Running') is pin['running']
                 and inventory_container_fingerprint(row) == pin['configurationSha256'], 'container_pin')
        return output

    def images(self):
        rows = self.h.docker('GET', '/images/json?all=1')
        need(isinstance(rows, list) and len(rows) <= 150, 'image_bound')
        ids = {item['Id'] for item in rows}
        need(len(ids) == len(rows) and ids == set(OBSERVED_IMAGE_IDS) - set(self.removed), 'image_set_changed')
        return {identifier: self.h.docker('GET', '/images/' + identifier + '/json') for identifier in sorted(ids)}

    def prepare(self):
        h = self.h
        state = self.check_authority(self.authority)
        self.protected = referenced_images(self.authority['publicationState'])
        self.proof_files, self.protected_containers = [], []
        self.closed_proof = self.verify_closed_target(TARGETS[0])
        self.original_containers = self.containers()
        for reference in (state['current'], state['rollback']):
            receipt = h.verified_history(reference)
            directory, _ = h.reference_plan(reference, receipt)
            h.generation_reference(reference, receipt['nonce'])
            pin = PROTECTED_HISTORY[reference['runtimeSha']]
            need(reference['imageId'] == pin['imageId'] and sha(receipt['nonce'].encode())[:16] == pin['attemptHash'],
                 'protected_history_identity')
            for name, digest in pin['proofSha256'].items():
                filename = directory / name
                h.regular(filename, 256 * 1024)
                need(h.file_sha(filename) == digest, 'protected_history_proof')
                self.proof_files.append((filename, digest))
            manifest = directory / 'generation' / 'GENERATION.json'
            h.regular(manifest, 256 * 1024)
            need(h.file_sha(manifest) == MANIFEST, 'protected_manifest')
            self.proof_files.append((manifest, MANIFEST))
            matches = [row for row in self.original_containers.values()
                       if (row.get('Config', {}).get('Labels') or {}).get('avtocena.china.nonce') == receipt['nonce']]
            need(len(matches) == 1, 'protected_container')
            h.check_mounted_reference(matches[0], reference, receipt['nonce'])
            self.protected_containers.append((matches[0]['Id'], reference, receipt['nonce']))
            if reference == state['current']:
                self.current, self.current_nonce = reference, receipt['nonce']
        self.live = h.verify_live_reference(self.current, self.current_nonce)
        self.ingress = h.CONFIG.read_bytes()
        self.container_fingerprints = {key: container_fingerprint(row, h) for key, row in self.original_containers.items()}
        self.protected.update(row['Image'] for row in self.original_containers.values())
        self.original_images = self.images()
        self.image_fingerprints = {key: image_fingerprint(row) for key, row in self.original_images.items()}
        validate_image(self.original_images[TARGETS[0]['id']], TARGETS[0], self.protected, self.policy)
        self.before = self.free()
        self.fence()

    def verify_closed_target(self, target):
        runtime, image, expected = target['runtimeSha'], target['id'], target['proofSha256']
        home = self.h.BASE / runtime / 'china-next'
        for parent in (self.h.BASE, home.parent, home):
            self.h.private_directory(parent)
        directories = list(home.iterdir())
        need(len(directories) <= 64, 'closed_candidate_bound')
        matches = [directory for directory in directories
                   if re.fullmatch(r'[a-f0-9]{32}', directory.name) and directory.is_dir()
                   and not directory.is_symlink() and sha(directory.name.encode())[:16] == target['attemptHash']]
        need(len(matches) == 1, 'closed_candidate_match')
        directory = matches[0]
        self.h.private_directory(directory)
        self.require_absent(directory / 'ACCEPTED.json', 'closed_candidate_accepted')
        self.require_absent(directory / 'ACCEPTED.pending', 'closed_candidate_accepted')
        values = {}
        for name, checksum in expected.items():
            value, raw = self.h.diagnosis_json(directory / name)
            need(sha(raw) == checksum, 'closed_candidate_proof')
            values[name] = value
            self.proof_files.append((directory / name, checksum))
        plan, rollback, cleanup = (values[name] for name in ('PLAN.json', 'ROLLED_BACK.json', 'FAILED_CODE_CLEANUP.json'))
        self.h.validate_plan(plan)
        need(self.h.code_update(plan), 'closed_candidate_plan')
        previous = plan.get('previousAcceptedState')
        need(plan.get('runtimeSha') == runtime and plan.get('imageId') == image
             and plan.get('generationId') == GENERATION and plan.get('generationManifestSha256') == MANIFEST
             and plan.get('nonce') == directory.name == rollback.get('nonce') == cleanup.get('nonce')
             and isinstance(previous, dict) and isinstance(previous.get('current'), dict)
             and plan.get('previousAcceptedStateSha256') == fingerprint(previous)
             and previous['current'].get('runtimeSha') == target['retainedRuntimeSha']
             and previous['current'].get('imageId') == target['retainedImageId'], 'closed_candidate_plan')
        need(rollback.get('kind') == 'china-host-rollback-v1' and rollback.get('release') == runtime
             and rollback.get('imageId') == image and rollback.get('retainedRuntimeSha') == target['retainedRuntimeSha']
             and rollback.get('retainedImageId') == target['retainedImageId']
             and rollback.get('previousAcceptedETag') == plan.get('previousAcceptedETag')
             and rollback.get('previousAcceptedStateSha256') == plan['previousAcceptedStateSha256']
             and all(rollback.get(key) is True for key in ('retainedRunning', 'candidateRemoved', 'ingressRestored')),
             'closed_candidate_rollback')
        need(cleanup.get('kind') == 'china-failed-code-bulk-cleanup-v1' and cleanup.get('runtimeSha') == runtime
             and cleanup.get('completed') is True and cleanup.get('protectedDeploymentsPreserved') is True
             and cleanup.get('imagesDeleted') == 0 and cleanup.get('directoriesDeleted') == 0
             and cleanup.get('planSha256') == expected['PLAN.json']
             and cleanup.get('rollbackSha256') == expected['ROLLED_BACK.json'], 'closed_candidate_cleanup')
        self.target_directory, self.target_plan, self.target_nonce = directory, plan, directory.name
        self.require_target_path()
        return values

    @staticmethod
    def require_absent(filename, code):
        try:
            filename.lstat()
        except FileNotFoundError:
            return
        need(False, code)

    def require_target_path(self):
        for parent in (self.h.BASE, self.target_directory.parent.parent, self.target_directory.parent,
                       self.target_directory, self.target_directory / 'generation'):
            self.h.private_directory(parent)

    def require_bulk_absent(self, rows):
        self.require_target_path()
        self.require_absent(self.target_directory / 'ACCEPTED.json', 'closed_candidate_accepted')
        self.require_absent(self.target_directory / 'ACCEPTED.pending', 'closed_candidate_accepted')
        need(not any(row['Image'] == TARGETS[0]['id'] or
             (row.get('Config', {}).get('Labels') or {}).get('avtocena.china.nonce') == self.target_nonce
             for row in rows.values()), 'target_container_reference')
        for descriptor in self.target_plan['files']:
            name = descriptor['name']
            if name in self.h.HOST_BULK_FILES:
                parent = self.target_directory if name == 'image.tar' else self.target_directory / 'generation'
                self.require_absent(parent / name, 'target_bulk_present')
            self.require_absent(self.target_directory / (name + '.incoming.gz'), 'target_upload_present')

    def fence(self):
        h = self.h
        self.check_authority(self.authority)
        need(h.CONFIG.read_bytes() == self.ingress, 'ingress_changed')
        rows = self.containers()
        need({key: container_fingerprint(row, h) for key, row in rows.items()} == self.container_fingerprints,
             'container_changed')
        images = self.images()
        expected = {key: value for key, value in self.image_fingerprints.items() if key not in self.removed}
        need({key: image_fingerprint(row) for key, row in images.items()} == expected, 'image_changed')
        self.require_bulk_absent(rows)
        for filename, digest in self.proof_files:
            h.regular(filename, 256 * 1024)
            need(h.file_sha(filename) == digest, 'proof_changed')
        for identity, reference, nonce in self.protected_containers:
            h.check_mounted_reference(rows[identity], reference, nonce)
        h.verify_live_reference(self.current, self.current_nonce)
        return rows, images

    def prepared(self):
        return {'kind': 'korea-code99-image-prepared-v1', 'target': TARGETS[0], 'imagesPlanned': 1,
                'containersPreserved': 4, 'otherImagesPreserved': 12, 'diskFreeBytesBefore': self.before,
                'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256}

    def step(self, message):
        need(set(message) == {'action', 'index', 'authority'} and message['action'] == 'remove'
             and type(message['index']) is int and message['index'] == self.sequence
             and self.sequence < len(TARGETS), 'sequence')
        self.check_authority(message['authority'])
        rows, images = self.fence()
        expected = TARGETS[self.sequence]
        protected = self.protected | referenced_images(self.check_authority(message['authority'])) | {row['Image'] for row in rows.values()}
        validate_image(images[expected['id']], expected, protected, self.policy)
        self.h.verify_live_reference(self.current, self.current_nonce)
        before = self.free()
        self.inflight = True
        result = self.h.docker('DELETE', '/images/' + expected['id'] + '?force=false&noprune=true')
        need(isinstance(result, list), 'delete_reply')
        self.removed.append(expected['id'])
        self.fence()
        self.h.verify_live_reference(self.current, self.current_nonce)
        after = self.free()
        self.inflight = False
        value = {'kind': 'korea-code99-image-removed-v1', 'index': self.sequence, 'imageId': expected['id'],
                 'diskFreeBytesBefore': before, 'diskFreeBytesAfter': after, 'measuredFreeBytesChange': after - before, 'planSha256': plan_sha256(),
                 'inventoryReportSha256': INVENTORY_REPORT_SHA256, 'containersPreserved': 4, 'otherImagesPreserved': 12}
        self.steps.append(value)
        self.sequence += 1
        return value

    def finish(self, message):
        need(set(message) == {'action', 'authority'} and message['action'] == 'finish'
             and self.sequence == len(TARGETS), 'finish')
        self.check_authority(message['authority'])
        self.fence()
        self.h.verify_live_reference(self.current, self.current_nonce)
        after = self.free()
        return {'kind': 'korea-code99-image-result-v1', 'completed': True, 'imagesRemoved': self.removed,
                'diskFreeBytesBefore': self.before, 'diskFreeBytesAfter': after,
                'measuredFreeBytesChange': after - self.before, 'containersPreserved': len(self.original_containers),
                'containersDeleted': 0, 'filesDeleted': 0, 'volumesDeleted': 0, 'otherImagesPreserved': 12,
                'acceptedStateWrites': 0, 'intentStateWrites': 0,
                'liveRuntimeSha': CURRENT, 'rollbackRuntimeSha': ROLLBACK, 'generationId': GENERATION, 'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256}

    def close(self):
        for descriptor in reversed(self.locks):
            os.close(descriptor)
        self.locks = []


def module_from_source(name, raw, expected):
    fixed = {'code99_verified_host': HOST_SOURCE_SHA256, 'code99_retention_policy': POLICY_SOURCE_SHA256}
    need(name in fixed and expected == fixed[name] and isinstance(raw, str)
         and 0 < len(raw.encode()) <= 1024 * 1024 and sha(raw.encode()) == fixed[name], 'source')
    result = types.ModuleType(name)
    exec(compile(raw, name + '.py', 'exec'), result.__dict__)
    return result


def main():
    validate_targets()
    if sys.argv[1:] == ['--verify-targets']:
        emit({'imagesPlanned': 1, 'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256,
              'hostSourceSha256': HOST_SOURCE_SHA256, 'policySourceSha256': POLICY_SOURCE_SHA256})
        return
    need(not sys.argv[1:], 'arguments')
    cleanup, phase = None, 'prepare'
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(RuntimeError('korea_code99_image_cleanup_deadline')))
    signal.alarm(240)
    try:
        value = read_message()
        need(set(value) == {'hostSource', 'hostSourceSha256', 'policySource', 'policySourceSha256', 'authority'}, 'bootstrap')
        host = module_from_source('code99_verified_host', value['hostSource'], value['hostSourceSha256'])
        policy = module_from_source('code99_retention_policy', value['policySource'], value['policySourceSha256'])
        cleanup = Cleanup(host, policy, value['authority'])
        emit(cleanup.prepared())
        phase = 'remove'
        emit(cleanup.step(read_message()))
        phase = 'finish'
        emit(cleanup.finish(read_message()))
    except BaseException as error:
        code = str(error)
        emit({'kind': 'korea-code99-image-error-v1', 'phase': phase,
              'imagesRemoved': len(cleanup.removed) if cleanup is not None else 0,
              'errorCode': code if re.fullmatch(r'(?:korea_code99_image_cleanup|china_host)_[a-z0-9_]{1,140}', code)
              else 'korea_code99_image_cleanup_host_failed', 'uncertain': bool(cleanup and cleanup.inflight),
              'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256})
        raise SystemExit(1)
    finally:
        if cleanup is not None:
            cleanup.close()
        signal.alarm(0)

if __name__ == '__main__':
    main()

