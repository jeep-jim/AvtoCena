#!/usr/bin/env python3
"""Reobserve the exact prior-50 image prepare, with no removal capability.

This is a fresh read-only observation, never proof of release51's past cause.
The reviewed host module is loaded from pinned bytes; its main/RPC loop is not
run. Both module and policy remain unchanged on disk and in the repository.
"""
import argparse  # preload the pinned policy's imports before the read fence
import ast
import copy
import encodings.idna
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import sys
import types

HOST_SOURCE_SHA256 = 'c432fd96247f64c6bcf3831e8e5113996345c6f870456c4dfce5e31e0a61d60f'
POLICY_SOURCE_SHA256 = 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366'
TARGET_RUNTIME = 'ba3517da5d0597548d130fb8c399dc735b5c2aae'
TARGET_IMAGE = 'sha256:891f08f13caf387e1adfac429fc13238f5aab5cdf39659c7dcd189f68053dff6'
TARGET_NONCE = '053be953501ada18bf92a2aacc26b192'
TARGET_OWNER = {'runId': '46196707385', 'attempt': '1', 'revision': 'a4aa19b04055534ddbeda443be127f11f60a941b'}
RETAINED_RUNTIME = '5b1e513dc9af3735e3b757c6fe7da763aa92837e'
EXPECTED_WITNESS_SHA256 = 'bb3db083698ede4e298334bec5111f4d94d3ae993e5aca6de894a4ae52b0c4a9'
INPUT_MAX_BYTES = 2 * 1024 * 1024
REPORT_MAX_BYTES = 4096
DEADLINE_SECONDS = 75
DOCKER_GET_LIMIT = 128
HEALTH_GET_LIMIT = 8
FILE_READ_LIMIT = 512
DECODED_READ_LIMIT = 64 * 1024 * 1024
RESULT_STATUSES = ['already_absent', 'protected', 'not_applicable']
ERROR_CLASSES = ['ReleaseError', 'BlockingIOError', 'FileNotFoundError', 'PermissionError',
                 'TimeoutError', 'OSError', 'JSONDecodeError', 'ValueError', 'TypeError', 'KeyError', 'Unexpected', 'ProbeError']
ERROR_SITES = ['input', 'module_load', 'prepare', 'close', 'authority', 'select_target', 'pin_protected',
               'assert_protected', 'check_references', 'require_retired_files', 'inspect_target', 'fence', 'free', 'unknown']
PROBE_CODES = {'cleanup51_' + code for code in ('input_invalid', 'source_invalid', 'target_mismatch',
               'readonly_violation', 'read_limit', 'deadline', 'result_invalid', 'lock_release_failed')}
_active_guard = None
_audit_installed = False


class ProbeError(Exception):
    pass


def need(value, code):
    if not value:
        raise ProbeError('cleanup51_' + code)


def encoded(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def sha(value):
    return hashlib.sha256(value).hexdigest()


def exact(value, keys):
    return type(value) is dict and set(value) == set(keys)


def checked_sources(host_source, policy_source):
    need(type(host_source) is str and type(policy_source) is str, 'source_invalid')
    need(sha(host_source.encode()) == HOST_SOURCE_SHA256 and
         sha(policy_source.encode()) == POLICY_SOURCE_SHA256, 'source_invalid')


def host_error_codes(source):
    """Finite codes from the immutable program, not a permissive text prefix."""
    need(type(source) is str and sha(source.encode()) == HOST_SOURCE_SHA256, 'source_invalid')
    result = {'china_host_operation_failed'} | PROBE_CODES
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, ast.Call):
            continue
        name = node.func.id if isinstance(node.func, ast.Name) else node.func.attr if isinstance(node.func, ast.Attribute) else ''
        index = 1 if name in {'need', 'require_absent'} else 0 if name == 'ReleaseError' else None
        if index is None or len(node.args) <= index or not isinstance(node.args[index], ast.Constant):
            continue
        code = node.args[index].value
        if type(code) is str and re.fullmatch(r'[a-z][a-z0-9_]{0,119}', code):
            result.add(code if name == 'ReleaseError' else 'china_host_' + code)
    result.update('china_host_docker_http_' + str(status) for status in range(100, 600))
    return result


def definition(source):
    return {'version': 1, 'kind': 'japan-cleanup51-host-definition-v1',
            'inputMaxBytes': INPUT_MAX_BYTES, 'reportMaxBytes': REPORT_MAX_BYTES,
            'errorCodes': [None, *sorted(host_error_codes(source))], 'errorClasses': [None, *ERROR_CLASSES],
            'errorSites': [None, *ERROR_SITES],
            'resultStatuses': [None, *RESULT_STATUSES], 'hostSourceSha256': HOST_SOURCE_SHA256,
            'policySourceSha256': POLICY_SOURCE_SHA256, 'targetRuntimeSha': TARGET_RUNTIME,
            'targetImageId': TARGET_IMAGE, 'nonce': TARGET_NONCE, 'owner': TARGET_OWNER,
            'expectedWitnessSha256': EXPECTED_WITNESS_SHA256,
            'deadlineSeconds': DEADLINE_SECONDS, 'dockerGetLimit': DOCKER_GET_LIMIT,
            'healthGetLimit': HEALTH_GET_LIMIT, 'fileReadLimit': FILE_READ_LIMIT,
            'decodedReadLimit': DECODED_READ_LIMIT}


def checked_input(value):
    need(exact(value, ['version', 'kind', 'publication', 'currentState', 'hostSource', 'policySource'])
         and type(value['version']) is int and value['version'] == 1
         and value['kind'] == 'japan-cleanup51-host-input-v1', 'input_invalid')
    checked_sources(value['hostSource'], value['policySource'])
    publication = value['publication']
    need(exact(publication, ['accepted', 'intent']) and value['currentState'] == publication,
         'target_mismatch')
    need(sha(encoded(publication)) == EXPECTED_WITNESS_SHA256, 'target_mismatch')
    intent = publication.get('intent', {}).get('value', {})
    state = publication.get('accepted', {}).get('value', {})
    candidate = intent.get('candidate', {})
    need(intent.get('status') == 'aborted' and intent.get('transition') == 'code-update'
         and intent.get('resolution', {}).get('kind') == 'rolled_back'
         and intent.get('nonce') == TARGET_NONCE and intent.get('owner') == TARGET_OWNER
         and candidate.get('runtimeSha') == TARGET_RUNTIME and candidate.get('imageId') == TARGET_IMAGE
         and state.get('current', {}).get('runtimeSha') == RETAINED_RUNTIME, 'target_mismatch')
    return {'action': 'prepare', 'publication': copy.deepcopy(publication),
            'currentState': copy.deepcopy(publication), 'policySource': value['policySource'],
            'policySourceSha256': POLICY_SOURCE_SHA256}


def load_host(source):
    need(sha(source.encode()) == HOST_SOURCE_SHA256, 'source_invalid')
    module = types.ModuleType('cleanup51_exact_release_host')
    # compile/exec deliberately avoids importlib's on-disk bytecode cache.
    exec(compile(source, '<pinned-release-host>', 'exec'), module.__dict__)
    return module


def _audit(event, args):
    if _active_guard is not None:
        _active_guard.audit(event, args)


class ReadOnlyGuard:
    """Negative capabilities cover writes/processes as well as HTTP methods."""
    def __init__(self, module):
        self.module = module
        self.original_os = module.os
        self.original_docker = module.docker
        self.original_response = module.response_json
        self.original_remove = module.TerminalAppImageCleanup.remove
        self.original_new_file = module.new_file
        self.original_command = module.command
        self.fds = set()
        self.docker_gets = self.health_gets = self.file_reads = self.decoded_bytes = 0

    @staticmethod
    def forbidden(*_args, **_kwargs):
        raise ProbeError('cleanup51_readonly_violation')

    @staticmethod
    def readable(filename):
        if not isinstance(filename, (str, bytes, os.PathLike)):
            return False
        path = os.fsdecode(filename)
        if not path.startswith('/') or '..' in path.split('/'):
            return False
        return (path.startswith('/opt/avtocena/releases/') or path == '/opt/avtocena/releases'
                or path in {'/etc/nginx/conf.d/avtocena-prepare.conf',
                            '/run/lock/avtocena-staging-prepare.lock', '/run/lock/avtocena-runtime-change.lock'})

    def audit(self, event, args):
        if event == 'open':
            filename, mode, flags = args
            need(not (type(mode) is str and any(letter in mode for letter in 'wax+'))
                 and not (type(flags) is int and flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND)),
                 'readonly_violation')
            need((type(filename) is int and filename in self.fds) or self.readable(filename), 'readonly_violation')
            self.file_reads += 1
            need(self.file_reads <= FILE_READ_LIMIT, 'read_limit')
        elif event in {'os.listdir', 'os.scandir'}:
            need(self.readable(args[0]), 'readonly_violation')
        elif event in {'os.remove', 'os.rename', 'os.rmdir', 'os.mkdir', 'os.link', 'os.symlink',
                       'os.chmod', 'os.chown', 'os.truncate', 'os.utime', 'os.system', 'os.exec',
                       'os.posix_spawn', 'subprocess.Popen', 'pty.spawn', 'socket.bind'}:
            self.forbidden()
        elif event == 'socket.connect':
            address = args[1]
            need(address == '/var/run/docker.sock' or
                 (type(address) is tuple and len(address) == 2 and address[0] == '127.0.0.1'
                  and type(address[1]) is int and 3000 <= address[1] < 4000), 'readonly_violation')
        elif event == 'socket.getaddrinfo':
            need(args[0] == '127.0.0.1' and type(args[1]) is int and 3000 <= args[1] < 4000,
                 'readonly_violation')

    def account(self, value):
        self.decoded_bytes += len(encoded(value))
        need(self.decoded_bytes <= DECODED_READ_LIMIT, 'read_limit')
        return value

    def docker(self, method, target, body=None):
        need(method == 'GET' and body is None and type(target) is str and
             (target in {'/containers/json?all=1', '/images/json?all=1', '/images/' + TARGET_IMAGE + '/json'}
              or re.fullmatch(r'/containers/[a-f0-9]{64}/json', target)), 'readonly_violation')
        self.docker_gets += 1
        need(self.docker_gets <= DOCKER_GET_LIMIT, 'read_limit')
        return self.account(self.original_docker(method, target, body))

    def response_json(self, port, route, timeout=30):
        need(type(port) is int and 3000 <= port < 4000 and route == '/api/health'
             and type(timeout) in (int, float) and 0 < timeout <= 5, 'readonly_violation')
        self.health_gets += 1
        need(self.health_gets <= HEALTH_GET_LIMIT, 'read_limit')
        return self.account(self.original_response(port, route, timeout))

    def open(self, filename, flags, *args, **kwargs):
        # Production prepare opens only these pre-existing lock files directly.
        need(os.fsdecode(filename) in {'/run/lock/avtocena-staging-prepare.lock',
                                      '/run/lock/avtocena-runtime-change.lock'}
             and not flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND), 'readonly_violation')
        fd = self.original_os.open(filename, flags, *args, **kwargs)
        self.fds.add(fd)
        return fd

    def close(self, fd):
        self.original_os.close(fd)
        self.fds.discard(fd)

    def __enter__(self):
        global _active_guard, _audit_installed
        need(_active_guard is None, 'readonly_violation')
        if not _audit_installed:
            sys.addaudithook(_audit)
            _audit_installed = True
        guard = self

        class OsProxy:
            def __getattr__(self, key):
                return getattr(guard.original_os, key)
            open = staticmethod(guard.open)
            close = staticmethod(guard.close)

        self.module.os = OsProxy()
        self.module.docker = self.docker
        self.module.response_json = self.response_json
        self.module.TerminalAppImageCleanup.remove = self.forbidden
        self.module.new_file = self.module.command = self.forbidden
        _active_guard = self
        return self

    def __exit__(self, *_args):
        global _active_guard
        try:
            # Only descriptors opened by this prepare can reach this cleanup.
            for fd in list(self.fds):
                self.close(fd)
        finally:
            _active_guard = None
            self.module.os = self.original_os
            self.module.docker = self.original_docker
            self.module.response_json = self.original_response
            self.module.TerminalAppImageCleanup.remove = self.original_remove
            self.module.new_file = self.original_new_file
            self.module.command = self.original_command


def checked_result(value):
    need(type(value) is dict and value.get('version') == 1 and value.get('witnessSha256') == EXPECTED_WITNESS_SHA256
         and value.get('runtimeSha') == TARGET_RUNTIME and value.get('imageId') == TARGET_IMAGE, 'result_invalid')
    if value.get('kind') == 'china-terminal-app-image-prepared-v1':
        need(set(value) == {'version', 'kind', 'runtimeSha', 'imageId', 'witnessSha256'}, 'result_invalid')
        return 'prepared', None
    need(value.get('kind') == 'china-terminal-app-image-cleanup-v1' and value.get('completed') is True
         and value.get('uncertain') is False and type(value.get('imagesRemoved')) is int and value['imagesRemoved'] == 0
         and value.get('status') in RESULT_STATUSES, 'result_invalid')
    return 'terminal', value['status']


def error_site(error, fallback):
    # The synthetic compile filename is fixed by load_host. Only a known
    # logical frame name leaves this function, never a path, line or trace.
    trace = error.__traceback__
    while trace is not None:
        code = trace.tb_frame.f_code
        if code.co_filename == '<pinned-release-host>' and code.co_name in ERROR_SITES:
            return code.co_name
        trace = trace.tb_next
    return fallback if fallback in ERROR_SITES else 'unknown'


def inspect(value):
    report = {'version': 1, 'kind': 'japan-cleanup51-host-inspection-v1', 'readOnly': True,
              'prepared': False, 'resultStatus': None, 'status': 'failed', 'errorCode': None,
              'errorClass': None, 'errorSite': None, 'targetRuntimeSha': TARGET_RUNTIME, 'targetImageId': TARGET_IMAGE,
              'witnessSha256': None, 'locksReleased': True, 'hostMutations': 0, 'sourceRequests': 0}
    module = guard = cleanup = None
    phase = 'input'
    codes = PROBE_CODES | {'china_host_operation_failed'}
    try:
        params = checked_input(value)
        report['witnessSha256'] = EXPECTED_WITNESS_SHA256
        codes = host_error_codes(value['hostSource'])
        phase = 'module_load'
        module = load_host(value['hostSource'])
        guard = ReadOnlyGuard(module)
        phase = 'prepare'
        with guard:
            try:
                cleanup = module.TerminalAppImageCleanup(params)
                report['status'], report['resultStatus'] = checked_result(cleanup.prepared())
                report['prepared'] = True
            finally:
                if cleanup is not None:
                    cleanup.close()
    except BaseException as error:
        name = type(error).__name__
        report['status'], report['prepared'], report['resultStatus'] = 'failed', False, None
        report['errorClass'] = name if name in ERROR_CLASSES else 'Unexpected'
        report['errorSite'] = error_site(error, phase)
        # No raw text, paths, causes or arbitrary exception attributes escape.
        if isinstance(error, ProbeError) or module is not None and isinstance(error, module.ReleaseError):
            code = str(error)
            report['errorCode'] = code if code in codes else 'china_host_operation_failed'
        else:
            report['errorCode'] = 'china_host_operation_failed'
    report['locksReleased'] = guard is None or not guard.fds
    if not report['locksReleased']:
        report.update(status='failed', prepared=False, resultStatus=None,
                      errorCode='cleanup51_lock_release_failed', errorClass='ProbeError', errorSite='close')
    need(len(encoded(report)) <= REPORT_MAX_BYTES, 'result_invalid')
    return report


def no_duplicates(pairs):
    result = {}
    for key, value in pairs:
        need(key not in result, 'input_invalid')
        result[key] = value
    return result


def main():
    if sys.argv[1:] == ['--describe']:
        source = Path(__file__).with_name('release-host.py').read_text()
        print(json.dumps(definition(source), separators=(',', ':')))
        return
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(ProbeError('cleanup51_deadline')))
    signal.setitimer(signal.ITIMER_REAL, DEADLINE_SECONDS)
    try:
        try:
            need(len(sys.argv) == 1, 'input_invalid')
            raw = sys.stdin.buffer.read(INPUT_MAX_BYTES + 1)
            need(0 < len(raw) <= INPUT_MAX_BYTES, 'input_invalid')
            value = json.loads(raw.decode('utf8'), object_pairs_hook=no_duplicates,
                               parse_constant=lambda _value: need(False, 'input_invalid'))
        except BaseException:
            value = None
        report = inspect(value)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
    print(json.dumps(report, separators=(',', ':')))


if __name__ == '__main__':
    main()
