#!/usr/bin/env python3
"""Six pinned obsolete application images; no file, source, container or volume deletion."""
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

CURRENT = 'a2305966a5144be2aa3410a3826520bc63b785d4'
ROLLBACK = 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
GENERATION = 'gen_china_46910850542_1'
MANIFEST = '74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6'
INVENTORY_RUN_ID = 47446202307
INVENTORY_REPORT_SHA256 = '7b0524d4ef07a640adb26e0b47795d2c43de019f2af65b6be385691016b59f62'
INVENTORY_SNAPSHOT_SHA256 = '89d573220af40dcb923d7a7cab15124b6a865d58c327ffa1df932e1d7f45451b'
HOST_SOURCE_SHA256 = '6b7deffcbf3fe86faa039d8e235e9a3c5595ea7585beb777322e47d28252a36d'
POLICY_SOURCE_SHA256 = 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366'
TARGETS = [{'id': 'sha256:349216b80a83a258f9f60fb8b52efb9d0e9d5f7003ef281bf7b02840f25e02a9',
  'runtimeSha': 'a4f23e648d3de2a8a23c9a16942a286b91bb39b4',
  'sizeBytes': 258586740,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': '196c996d85d6b5ee40385a79376a51cad4dcc76e1ef6983321622662ff70aad0',
  'digestsSha256': 'a6381cfe40c3a7f142ab8c6e4c7301ad3e44a40e285e8a2deb21337c22b85c5f',
  'history': [{'attemptHash': '417d8bc8a3e87b36',
               'outcome': 'rolled_back',
               'generationId': 'gen_china_45875678028_1',
               'generationManifestSha256': '58263ea4dc5642c9ff6f544830e9d3536ba702fb729a7a8c33b049b70b737038',
               'proofSha256': {'PLAN.json': '587a4b2853b5f3542cd229e5336c913015f5f42e68a1b287461b2c94506d38e6',
                               'ROLLED_BACK.json': '4ad4653a70a23f86bc0ba77bfa08b336d3bd9d9a3a8f2bc0107067ea965165db',
                               'FAILED_CODE_CLEANUP.json': '2b316d7334afe21911f6468286a62df9746be0a657a2889485ed4592fd992657'},
               'retainedRuntimeSha': 'a5ca426eec2663eb17c2df69fe2bfed46e2b8740',
               'retainedImageId': 'sha256:7fabcde790be0cb6d2549b646178d39ddc235c9fb1def8b66df48f7296d81647'}]},
 {'id': 'sha256:5a2b257b33deb80b3e81d30764f820cc14db3e06bacf935d07e1ca5c6e8ad3c8',
  'runtimeSha': '0f624d72525567d9593af5a813f5e878814193b2',
  'sizeBytes': 258583490,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': '2ec50eaf028a31d232d978bde1d84d4d57078f909fa0c01f29040ee38234b93f',
  'digestsSha256': '1dc346795978f48fc1d568bf7f8a32dd4a6057bf790019faac79e0e34af5a617',
  'history': [{'attemptHash': '6260333cd15764a2',
               'outcome': 'rolled_back',
               'generationId': 'gen_china_45875678028_1',
               'generationManifestSha256': '58263ea4dc5642c9ff6f544830e9d3536ba702fb729a7a8c33b049b70b737038',
               'proofSha256': {'PLAN.json': 'eb51ce15abba8ff3f21a7300c59613fa6c98f8a5bf20322c67f7361d268004d7',
                               'ROLLED_BACK.json': '0319c982581bce1423317b0405d67a16dff434ac07fc67c532d6112fe28e6818',
                               'FAILED_CODE_CLEANUP.json': 'fef762a3c8de4e4be753d7e90d812edab593577422837ebc435d889493e32f13'},
               'retainedRuntimeSha': 'a5ca426eec2663eb17c2df69fe2bfed46e2b8740',
               'retainedImageId': 'sha256:7fabcde790be0cb6d2549b646178d39ddc235c9fb1def8b66df48f7296d81647'}]},
 {'id': 'sha256:67b7d640bf530e676668f7bd32cd44bcdbdd41fd01db873b1e776860da04ebcc',
  'runtimeSha': 'cda60b0cd5967f3fc8ff5c90d0f28dd8e8dd8dec',
  'sizeBytes': 258666553,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': 'cfb26d26d8fb9c3a879164b51c70d5680cbcd642b7b1a7bae4bdd364b9ecdbce',
  'digestsSha256': 'fdfd7ed9e861a335e54b7428fe0008ea24d934ec606bdb4e8492f3efc5dfa07c',
  'history': [{'attemptHash': 'a5e5ff5ed62c7e9f',
               'outcome': 'rolled_back',
               'generationId': 'gen_china_46077223993_1',
               'generationManifestSha256': 'bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7',
               'proofSha256': {'PLAN.json': '4d69720018ef3d9c746d115e367594f4a01d7b6cb6f0d3690fa96493c86208de',
                               'ROLLED_BACK.json': 'dc6af0f3ba0309d761683d1285b8f4aff8f7c019ba06d54fd3dfa4da4379863e',
                               'FAILED_CODE_CLEANUP.json': 'd9bdbc50f1aa1fb8419f716202e73651f95e45107fe6235846c65ce3123c4641'},
               'retainedRuntimeSha': '5b1e513dc9af3735e3b757c6fe7da763aa92837e',
               'retainedImageId': 'sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6'}]},
 {'id': 'sha256:864996bf09477b19c3939c52605b0459dfc1d17620f766f3f700aead79c99514',
  'runtimeSha': '92f3b904fbc6f58059d30b41361bc3867e9cded2',
  'sizeBytes': 258649528,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': 'cab9e717835dc2b0931341278f3f485b7c4e8d43b8f3bd96d1cac4853da9c19b',
  'digestsSha256': 'b00f95dd3053f684156833e5dfe32da05094ee2c5e87bed4a5e9b5b80354e216',
  'history': [{'attemptHash': '641ffada98410d78',
               'outcome': 'rolled_back',
               'generationId': 'gen_china_46077223993_1',
               'generationManifestSha256': 'bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7',
               'proofSha256': {'PLAN.json': 'd82f96ff930019044380ac131ef2eb55260ef3c644107e0d481555052cda1072',
                               'ROLLED_BACK.json': 'af680d877d838e5e9825ad43957b7c7ede31bb1c8296ae0b2e694019d3341ed3',
                               'FAILED_CODE_CLEANUP.json': 'bde59103fbedef5fb6bb13ac99333a10da99676b9a5c339fa583f1b03dc2e62b'},
               'retainedRuntimeSha': '5b1e513dc9af3735e3b757c6fe7da763aa92837e',
               'retainedImageId': 'sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6'}]},
 {'id': 'sha256:8ae738b860228534707b17eccf40c57163bd5e08c9aee0aa9cea2a2bd9c9fd6a',
  'runtimeSha': '36c7ea726e7f070d10dbc65afc6538f13c0c1a24',
  'sizeBytes': 258507305,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': '43899b5f6d57fcd8f6754c4f96bf3fde7813a5351ccc82b8ae00f62cd500550a',
  'digestsSha256': 'f31e49fd411d12b7770f5531eeadaefb2d592101321c6787436bfbedea3f433a',
  'history': [{'attemptHash': 'd568f2e24271cb73',
               'outcome': 'accepted',
               'generationId': 'gen_china_45655051136_1',
               'generationManifestSha256': '6711203fb59a70c99cda3c725eb4ee70654142b1871b0784516209d2903c0b8d',
               'proofSha256': {'PLAN.json': 'dc417eb79f5590df220b4fd9b2c8aab45e0a3d893f65d4c5eda8de2ea84e3114',
                               'ACCEPTED.json': 'ebef946f0e4cb0650be8931a86cc045958004c93a89af1e26bbaf42837a600d3'},
               'retainedRuntimeSha': 'd536c1547c4d82a339ed68ced7d8503f09b6810b',
               'retainedImageId': 'sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009'}]},
 {'id': 'sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009',
  'runtimeSha': 'd536c1547c4d82a339ed68ced7d8503f09b6810b',
  'sizeBytes': 258499964,
  'tagCount': 1,
  'digestCount': 1,
  'tagsSha256': '6bc5fbfe249218c4ee3ee53a2fa22bcadadd9c3ccb369f9e23efbc43211b1985',
  'digestsSha256': '8ae482c167a9daa22d75b10852610c434087d2df6e866f23ecee57dcf02a5881',
  'history': [{'attemptHash': '0ddc276f85ea2d45',
               'outcome': 'accepted',
               'generationId': 'gen_china_45369451603_1',
               'generationManifestSha256': 'd5745797cc162b82e0c0f0b1f49fef65f18f0d6649666562337183b18084dd75',
               'proofSha256': {'PLAN.json': '48d94f93a7998b7af275cae1c76afa775d5744a9581dba0694cad0170324f621',
                               'ACCEPTED.json': '87d3bdf6648c2122e7f6916673006d98997b4069875362206c91c90b0ea91369'},
               'retainedRuntimeSha': None,
               'retainedImageId': None},
              {'attemptHash': '6126db9e94c745c1',
               'outcome': 'accepted',
               'generationId': 'gen_china_45655051136_1',
               'generationManifestSha256': '6711203fb59a70c99cda3c725eb4ee70654142b1871b0784516209d2903c0b8d',
               'proofSha256': {'PLAN.json': '32c060600be1799350af87f7a47897e935eebf6dac4a32dfd10891a1061174b3',
                               'ACCEPTED.json': 'e4c05aa966fe34d21d411b8274af6c27e25a033950a3e353779f9599c08b7014'},
               'retainedRuntimeSha': 'd536c1547c4d82a339ed68ced7d8503f09b6810b',
               'retainedImageId': 'sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009'}]}]
CONTAINER_PINS = [{'id': 'e659780f3ed416c6f3d296a3075e203c880d889dcdead63f20a5060e9af092bc',
  'runtimeSha': 'a2305966a5144be2aa3410a3826520bc63b785d4',
  'imageId': 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540',
  'configurationSha256': 'b30a36c35adaad7e3541bc10498ed11e7fb190fa23ba6a5ea23d6a436b63799d',
  'running': True},
 {'id': 'a43ffc6f137cd7cdba97083183ca094e2b0c1b7f93165447c1dd253c07646a48',
  'runtimeSha': 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  'imageId': 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  'configurationSha256': '2ae0b6d6c36bb6487f29ce6e6f62885d5c50e714682b5c4c325c9ae9ae4be7ae',
  'running': True},
 {'id': '2c180485762c286c7e73f983cd0c93a718d9dec5c2f8e442e7ee44c1a51f6729',
  'runtimeSha': '56d6b94fea70457e0ce2b0820596da9972846b90',
  'imageId': 'sha256:7294634293906ae2bb95dd42625111894ef4a736115245a9c1097fbe59c213ba',
  'configurationSha256': '4eeabbd42092a3fa0c1c19110922f15302ec1b202d4b28a569bf301431bfe56d',
  'running': False},
 {'id': '21d2c808c25bad327a6d8ac13891d878aeb67fadce52350dcc6f1433e3f6ca78',
  'runtimeSha': '83ff17075e9188dcf227c8752dc064248d5f42e0',
  'imageId': 'sha256:4a055ba772496c7de89594acbbc1c1bc02ac2d2b20050cfad7f637d1f5646dfd',
  'configurationSha256': 'ab660c0ddc1ab44a4517f88e0599c1dc6a3863d933a252d5f4cf87876af43092',
  'running': False}]
OBSERVED_IMAGE_IDS = ['sha256:349216b80a83a258f9f60fb8b52efb9d0e9d5f7003ef281bf7b02840f25e02a9',
 'sha256:4a055ba772496c7de89594acbbc1c1bc02ac2d2b20050cfad7f637d1f5646dfd',
 'sha256:5a2b257b33deb80b3e81d30764f820cc14db3e06bacf935d07e1ca5c6e8ad3c8',
 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
 'sha256:67b7d640bf530e676668f7bd32cd44bcdbdd41fd01db873b1e776860da04ebcc',
 'sha256:7294634293906ae2bb95dd42625111894ef4a736115245a9c1097fbe59c213ba',
 'sha256:864996bf09477b19c3939c52605b0459dfc1d17620f766f3f700aead79c99514',
 'sha256:8ae738b860228534707b17eccf40c57163bd5e08c9aee0aa9cea2a2bd9c9fd6a',
 'sha256:93ed4336bd73431ab98e261c078dd3d62d5e5a802940eefa2e055eb7fad55aac',
 'sha256:e36c969dc5a21a1654d738a2fe76c4657cd75ad48ffeff4c87845f67035c6f6f',
 'sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009',
 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540']
PROTECTED_HISTORY = {'a2305966a5144be2aa3410a3826520bc63b785d4': {'attemptHash': 'c21d1dafe03c5aaa',
                                              'imageId': 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540',
                                              'proofSha256': {'PLAN.json': '07c6df634dcbfee36b62fc43284bd4b63c9b22898618435bf5c70aa69943001b',
                                                              'ACCEPTED.json': 'dbb0bbdc9dfc7ab1b202a4dbdaaf38da993eaf8092109659f1914358d86c46df'}},
 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64': {'attemptHash': '54ba089a3a3e0849',
                                              'imageId': 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
                                              'proofSha256': {'PLAN.json': '582990919b49fd749252cb13cf454d8ab70440d876665060219d6a2457a1de6d',
                                                              'ACCEPTED.json': 'd1e993118272be18b1123d6a71565857c5e8298c1c2eadce76b4035559ba3337'}}}
EXPECTED_PLAN_SHA256 = '7d7b9a162dfb219cacf72a5fbc792ab2da74742dcbb7c7d14b13778aae0a4ca8'

def need(value, code):
    if not value:
        raise RuntimeError('korea_obsolete_images_cleanup_' + code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def fingerprint(value):
    return sha(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())


def plan_definition():
    return {'inventoryRunId': INVENTORY_RUN_ID, 'inventoryReportSha256': INVENTORY_REPORT_SHA256,
            'inventorySnapshotSha256': INVENTORY_SNAPSHOT_SHA256, 'current': CURRENT, 'rollback': ROLLBACK,
            'generationId': GENERATION, 'generationManifestSha256': MANIFEST,
            'hostSourceSha256': HOST_SOURCE_SHA256, 'policySourceSha256': POLICY_SOURCE_SHA256,
            'targets': TARGETS, 'containers': CONTAINER_PINS, 'observedImageIds': OBSERVED_IMAGE_IDS,
            'protectedHistory': PROTECTED_HISTORY}


def plan_sha256():
    return fingerprint(plan_definition())


def validate_targets():
    need(plan_sha256() == EXPECTED_PLAN_SHA256 and INVENTORY_RUN_ID == 47446202307
         and len(TARGETS) == 6 and len({row['id'] for row in TARGETS}) == 6, 'fixed_plan')
    for target in TARGETS:
        need(set(target) == {'id', 'runtimeSha', 'sizeBytes', 'tagCount', 'digestCount', 'tagsSha256',
                            'digestsSha256', 'history'}
             and re.fullmatch(r'sha256:[a-f0-9]{64}', target['id'])
             and re.fullmatch(r'[a-f0-9]{40}', target['runtimeSha']) and target['runtimeSha'] not in (CURRENT, ROLLBACK)
             and type(target['sizeBytes']) is int and 0 < target['sizeBytes'] < 1024 ** 3
             and target['tagCount'] == target['digestCount'] == 1
             and all(re.fullmatch(r'[a-f0-9]{64}', target[key]) for key in ('tagsSha256', 'digestsSha256'))
             and 1 <= len(target['history']) <= 2, 'target_identity')
        for history in target['history']:
            names = {'PLAN.json', 'ACCEPTED.json'} if history['outcome'] == 'accepted' else {'PLAN.json', 'ROLLED_BACK.json', 'FAILED_CODE_CLEANUP.json'}
            need(set(history) == {'attemptHash', 'outcome', 'generationId', 'generationManifestSha256',
                                 'proofSha256', 'retainedRuntimeSha', 'retainedImageId'}
                 and history['outcome'] in ('accepted', 'rolled_back')
                 and re.fullmatch(r'[a-f0-9]{16}', history['attemptHash'])
                 and re.fullmatch(r'gen_china_[1-9][0-9]*_[1-9][0-9]*', history['generationId'])
                 and re.fullmatch(r'[a-f0-9]{64}', history['generationManifestSha256'])
                 and set(history['proofSha256']) == names
                 and all(re.fullmatch(r'[a-f0-9]{64}', digest) for digest in history['proofSha256'].values()), 'target_history')
    need(len(CONTAINER_PINS) == len({row['id'] for row in CONTAINER_PINS}) == 4
         and len(OBSERVED_IMAGE_IDS) == len(set(OBSERVED_IMAGE_IDS)) == 12
         and all(row['id'] in OBSERVED_IMAGE_IDS and row['id'] not in {pin['imageId'] for pin in CONTAINER_PINS} for row in TARGETS)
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
        state, intent = self.h.checked_publication_view(authority['publicationState'], committed=True)
        need(state.get('pending') is None and state['current']['runtimeSha'] == CURRENT
             and state['current']['imageId'] == PROTECTED_HISTORY[CURRENT]['imageId']
             and state['current']['generationId'] == GENERATION and state['current']['generationManifestSha256'] == MANIFEST
             and state['current']['proof']['hostReceiptSha256'] == PROTECTED_HISTORY[CURRENT]['proofSha256']['ACCEPTED.json']
             and state.get('rollback', {}).get('runtimeSha') == ROLLBACK
             and state['rollback']['imageId'] == PROTECTED_HISTORY[ROLLBACK]['imageId']
             and state['rollback']['proof']['hostReceiptSha256'] == PROTECTED_HISTORY[ROLLBACK]['proofSha256']['ACCEPTED.json']
             and state['rollback']['generationId'] == GENERATION and state['rollback']['generationManifestSha256'] == MANIFEST
             and intent.get('status') == 'committed' and intent.get('transition') == 'code-update', 'state')
        previous = self.h.checked_accepted_observation(intent.get('previous'))
        need(state['revision'] == previous['revision'] + 2, 'resolved_state')
        need(not ({target['id'] for target in TARGETS} & referenced_images(authority['publicationState'])), 'private_reference')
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
        self.target_histories = []
        for target in TARGETS:
            for history in target['history']:
                self.verify_target_history(target, history)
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
        for target in TARGETS:
            validate_image(self.original_images[target['id']], target, self.protected, self.policy)
        self.before = self.free()
        self.fence()

    def verify_target_history(self, target, history):
        home = self.h.BASE / target['runtimeSha'] / 'china-next'
        for parent in (self.h.BASE, home.parent, home):
            self.h.private_directory(parent)
        directories = list(home.iterdir())
        need(len(directories) <= 64, 'history_bound')
        matches = [directory for directory in directories if re.fullmatch(r'[a-f0-9]{32}', directory.name)
                   and directory.is_dir() and not directory.is_symlink()
                   and sha(directory.name.encode())[:16] == history['attemptHash']]
        need(len(matches) == 1, 'history_match')
        directory = matches[0]
        self.h.private_directory(directory)
        self.require_absent(directory / 'ACCEPTED.pending', 'history_pending')
        values = {}
        for name, digest in history['proofSha256'].items():
            value, raw = self.h.diagnosis_json(directory / name)
            need(sha(raw) == digest, 'history_proof')
            values[name] = value
            self.proof_files.append((directory / name, digest))
        plan = values['PLAN.json']
        need(plan.get('version') == 1 and plan.get('runtimeSha') == target['runtimeSha']
             and plan.get('imageId') == target['id'] and plan.get('nonce') == directory.name
             and plan.get('generationId') == history['generationId']
             and plan.get('generationManifestSha256') == history['generationManifestSha256'], 'history_plan')
        if history['outcome'] == 'rolled_back':
            self.require_absent(directory / 'ACCEPTED.json', 'history_outcome')
            self.h.private_directory(directory / 'generation')
            manifest = directory / 'generation' / 'GENERATION.json'
            self.h.regular(manifest, 256 * 1024)
            need(self.h.file_sha(manifest) == history['generationManifestSha256'], 'history_manifest')
            self.proof_files.append((manifest, history['generationManifestSha256']))
            self.h.validate_plan(plan)
            need(self.h.code_update(plan), 'history_plan')
            previous = plan.get('previousAcceptedState')
            need(isinstance(previous, dict) and plan.get('previousAcceptedStateSha256') == fingerprint(previous)
                 and previous.get('current', {}).get('runtimeSha') == history['retainedRuntimeSha']
                 and previous['current'].get('imageId') == history['retainedImageId'], 'history_previous')
            rollback, cleanup = values['ROLLED_BACK.json'], values['FAILED_CODE_CLEANUP.json']
            need(rollback.get('kind') == 'china-host-rollback-v1' and rollback.get('release') == target['runtimeSha']
                 and rollback.get('imageId') == target['id'] and rollback.get('nonce') == directory.name
                 and rollback.get('generationId') == history['generationId']
                 and rollback.get('generationManifestSha256') == history['generationManifestSha256']
                 and rollback.get('retainedRuntimeSha') == history['retainedRuntimeSha']
                 and rollback.get('retainedImageId') == history['retainedImageId']
                 and rollback.get('previousAcceptedETag') == plan.get('previousAcceptedETag')
                 and rollback.get('previousAcceptedStateSha256') == plan['previousAcceptedStateSha256']
                 and all(rollback.get(key) is True for key in ('retainedRunning', 'candidateRemoved', 'ingressRestored')), 'history_rollback')
            need(cleanup.get('kind') == 'china-failed-code-bulk-cleanup-v1' and cleanup.get('runtimeSha') == target['runtimeSha']
                 and cleanup.get('nonce') == directory.name and cleanup.get('completed') is True
                 and cleanup.get('protectedDeploymentsPreserved') is True
                 and cleanup.get('imagesDeleted') == cleanup.get('directoriesDeleted') == 0
                 and cleanup.get('planSha256') == history['proofSha256']['PLAN.json']
                 and cleanup.get('rollbackSha256') == history['proofSha256']['ROLLED_BACK.json'], 'history_cleanup')
        else:
            self.require_absent(directory / 'ROLLED_BACK.json', 'history_outcome')
            receipt = values['ACCEPTED.json']
            need(receipt.get('version') == 1 and receipt.get('kind') == 'china-host-acceptance-v1'
                 and receipt.get('release') == target['runtimeSha'] and receipt.get('imageId') == target['id']
                 and receipt.get('nonce') == directory.name and receipt.get('generationId') == history['generationId']
                 and receipt.get('generationManifestSha256') == history['generationManifestSha256'], 'history_acceptance')
        self.target_histories.append((target, history, directory, plan))

    @staticmethod
    def require_absent(filename, code):
        try:
            filename.lstat()
        except FileNotFoundError:
            return
        need(False, code)

    def require_history_fences(self, rows):
        for target, history, directory, plan in self.target_histories:
            for parent in (self.h.BASE, directory.parent.parent, directory.parent, directory):
                self.h.private_directory(parent)
            self.require_absent(directory / 'ACCEPTED.pending', 'history_pending')
            opposite = 'ACCEPTED.json' if history['outcome'] == 'rolled_back' else 'ROLLED_BACK.json'
            self.require_absent(directory / opposite, 'history_outcome')
            need(not any(row['Image'] == target['id'] or
                 (row.get('Config', {}).get('Labels') or {}).get('avtocena.china.nonce') == directory.name
                 for row in rows.values()), 'target_container_reference')
            if history['outcome'] == 'rolled_back':
                self.h.private_directory(directory / 'generation')
                for descriptor in plan['files']:
                    name = descriptor['name']
                    need(name in self.h.FILE_NAMES or name == 'image-receipt.json', 'history_file_scope')
                    if name in self.h.HOST_BULK_FILES:
                        parent = directory if name == 'image.tar' else directory / 'generation'
                        self.require_absent(parent / name, 'target_bulk_present')
                    self.require_absent(directory / (name + '.incoming.gz'), 'target_upload_present')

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
        self.require_history_fences(rows)
        for filename, digest in self.proof_files:
            h.regular(filename, 256 * 1024)
            need(h.file_sha(filename) == digest, 'proof_changed')
        for identity, reference, nonce in self.protected_containers:
            h.check_mounted_reference(rows[identity], reference, nonce)
        h.verify_live_reference(self.current, self.current_nonce)
        return rows, images

    def prepared(self):
        return {'kind': 'korea-obsolete-images-prepared-v1', 'targets': TARGETS, 'imagesPlanned': 6,
                'containersPreserved': 4, 'otherImagesPreserved': 6,
                'currentHealthVerified': True, 'containersUnchanged': True, 'diskFreeBytesBefore': self.before,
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
        self.check_authority(message['authority'])
        self.inflight = True
        result = self.h.docker('DELETE', '/images/' + expected['id'] + '?force=false&noprune=true')
        need(isinstance(result, list), 'delete_reply')
        self.removed.append(expected['id'])
        self.fence()
        self.h.verify_live_reference(self.current, self.current_nonce)
        after = self.free()
        self.inflight = False
        value = {'kind': 'korea-obsolete-images-removed-v1', 'index': self.sequence, 'imageId': expected['id'],
                 'diskFreeBytesBefore': before, 'diskFreeBytesAfter': after, 'measuredFreeBytesChange': after - before, 'planSha256': plan_sha256(),
                 'inventoryReportSha256': INVENTORY_REPORT_SHA256, 'containersPreserved': 4, 'otherImagesPreserved': 6,
                 'currentHealthVerified': True, 'containersUnchanged': True}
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
        return {'kind': 'korea-obsolete-images-result-v1', 'completed': True, 'imagesRemoved': self.removed,
                'diskFreeBytesBefore': self.before, 'diskFreeBytesAfter': after,
                'measuredFreeBytesChange': after - self.before, 'containersPreserved': len(self.original_containers),
                'containersDeleted': 0, 'filesDeleted': 0, 'volumesDeleted': 0, 'otherImagesPreserved': 6,
                'currentHealthVerified': True, 'containersUnchanged': True,
                'acceptedStateWrites': 0, 'intentStateWrites': 0,
                'liveRuntimeSha': CURRENT, 'rollbackRuntimeSha': ROLLBACK, 'generationId': GENERATION, 'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256}

    def close(self):
        for descriptor in reversed(self.locks):
            os.close(descriptor)
        self.locks = []


def module_from_source(name, raw, expected):
    fixed = {'obsolete_images_verified_host': HOST_SOURCE_SHA256, 'obsolete_images_retention_policy': POLICY_SOURCE_SHA256}
    need(name in fixed and expected == fixed[name] and isinstance(raw, str)
         and 0 < len(raw.encode()) <= 1024 * 1024 and sha(raw.encode()) == fixed[name], 'source')
    result = types.ModuleType(name)
    exec(compile(raw, name + '.py', 'exec'), result.__dict__)
    return result


def main():
    validate_targets()
    if sys.argv[1:] == ['--verify-targets']:
        emit({'imagesPlanned': 6, 'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256,
              'hostSourceSha256': HOST_SOURCE_SHA256, 'policySourceSha256': POLICY_SOURCE_SHA256})
        return
    need(not sys.argv[1:], 'arguments')
    cleanup, phase = None, 'prepare'
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(RuntimeError('korea_obsolete_images_cleanup_deadline')))
    signal.alarm(480)
    try:
        value = read_message()
        need(set(value) == {'hostSource', 'hostSourceSha256', 'policySource', 'policySourceSha256', 'authority'}, 'bootstrap')
        host = module_from_source('obsolete_images_verified_host', value['hostSource'], value['hostSourceSha256'])
        policy = module_from_source('obsolete_images_retention_policy', value['policySource'], value['policySourceSha256'])
        cleanup = Cleanup(host, policy, value['authority'])
        emit(cleanup.prepared())
        phase = 'remove'
        for _ in TARGETS:
            emit(cleanup.step(read_message()))
        phase = 'finish'
        emit(cleanup.finish(read_message()))
    except BaseException as error:
        code = str(error)
        emit({'kind': 'korea-obsolete-images-error-v1', 'phase': phase,
              'imagesRemoved': len(cleanup.removed) if cleanup is not None else 0,
              'errorCode': code if re.fullmatch(r'(?:korea_obsolete_images_cleanup|china_host)_[a-z0-9_]{1,140}', code)
              else 'korea_obsolete_images_cleanup_host_failed', 'uncertain': bool(cleanup and cleanup.inflight),
              'planSha256': plan_sha256(), 'inventoryReportSha256': INVENTORY_REPORT_SHA256})
        raise SystemExit(1)
    finally:
        if cleanup is not None:
            cleanup.close()
        signal.alarm(0)

if __name__ == '__main__':
    main()
