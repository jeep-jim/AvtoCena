import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {terminalAppImageCleanupFailureDiagnostic} from '../scripts/catalog-next/release-ssh.mjs';

const host = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
const classes = ['blocking_io', 'file_not_found', 'permission', 'timeout', 'os', 'json_decode', 'value', 'type', 'key', 'name', 'unexpected'];
const sites = ['prepare', 'authority', 'select_target', 'pin_protected', 'assert_protected', 'check_references', 'require_retired_files',
  'inspect_target', 'fence', 'free', 'read_outcome', 'reference_plan', 'generation_reference', 'accepted_predecessor', 'close', 'unknown'];
const prefix = 'china_host_app_image_exception_';

test('host reports only fixed exception class and deepest local function; never private exception text', () => {
  const result = execFileSync('python3', ['-I', '-B', '-c', String.raw`
import ast, importlib.util, json, sys
source = open(sys.argv[1]).read()
spec = importlib.util.spec_from_file_location('cleanup_diagnostic_offline', sys.argv[1])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
def forbidden(*args, **kwargs): raise AssertionError('no host operations in diagnostic tests')
m.docker = forbidden; m.subprocess.run = forbidden; m.socket.socket = forbidden
private = '/private/customer/path?token=secret-value'
errors = [(BlockingIOError(private), 'blocking_io'), (FileNotFoundError(private), 'file_not_found'),
 (PermissionError(private), 'permission'), (TimeoutError(private), 'timeout'), (OSError(private), 'os'),
 (json.JSONDecodeError(private, private, 0), 'json_decode'), (ValueError(private), 'value'),
 (TypeError(private), 'type'), (KeyError(private), 'key'), (NameError(private), 'name'),
 (RuntimeError(private), 'unexpected')]
codes = []
exec('def read_outcome(error):\n    raise error\ndef authority(error):\n    return read_outcome(error)\n', m.__dict__)
for error, expected in errors:
 try: m.authority(error)
 except BaseException as caught:
  code = m.terminal_app_image_exception_code(caught)
  assert code == 'china_host_app_image_exception_' + expected + '_read_outcome'
  assert private not in code; codes.append(code)
class Untrusted(FileNotFoundError): pass
assert m.terminal_app_image_exception_code(Untrusted(private)) == 'china_host_app_image_exception_unexpected_unknown'
for site in ${JSON.stringify(sites.filter(x => !['prepare','unknown'].includes(x)))}:
 exec('def ' + site + '(error):\n    raise error\n', m.__dict__)
 try: m.__dict__[site](ValueError(private))
 except BaseException as caught: assert m.terminal_app_image_exception_code(caught) == 'china_host_app_image_exception_value_' + site
# The constructor is exercised with a replacement body on the real class; no locks or private files are opened.
exec('def __init__(self, error):\n    raise error\n', m.__dict__)
m.TerminalAppImageCleanup.__init__ = m.__dict__['__init__']
try: m.TerminalAppImageCleanup(FileNotFoundError(private))
except BaseException as caught: assert m.terminal_app_image_exception_code(caught) == 'china_host_app_image_exception_file_not_found_prepare'
# The dispatch changes diagnostics only for this exact method and only non-ReleaseError exceptions.
tree = ast.parse(source)
main = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'main')
calls = [node for node in ast.walk(main) if isinstance(node, ast.If) and any(
 isinstance(child, ast.Call) and isinstance(child.func, ast.Name) and child.func.id == 'terminal_app_image_exception_code'
 for statement in node.body for child in ast.walk(statement))]
assert len(calls) == 1
assert ast.unparse(calls[0].test) == "locals().get('method') == 'retire_terminal_app_image' and (not isinstance(error, ReleaseError))"
print(json.dumps(codes))
`, host], {encoding: 'utf8', timeout: 30000});
  const codes = JSON.parse(result);
  assert.equal(codes.length, classes.length);
  for (const code of codes) assert.equal(terminalAppImageCleanupFailureDiagnostic(Error(code), 'host_prepare').code, code);
});

test('the transport accepts only the finite class/site matrix and keeps the existing diagnostic shape', () => {
  for (const kind of classes) for (const site of sites) {
    const code = prefix + kind + '_' + site;
    const actual = terminalAppImageCleanupFailureDiagnostic(Error(code), 'host_prepare');
    assert.deepEqual(actual, {version: 1, kind: 'china-terminal-app-image-failure-v1', phase: 'host_prepare', code});
    assert(Buffer.byteLength(JSON.stringify(actual)) <= 256);
  }
  for (const code of [prefix + 'file_not_found_private_path', prefix + 'arbitrary_prepare',
    prefix + 'file_not_found_prepare/private/token', '/private/customer-path', 'china_host_app_image_exception']) {
    assert.equal(terminalAppImageCleanupFailureDiagnostic(Error(code), 'host_prepare').code, 'operation_failed');
  }
  assert.equal(terminalAppImageCleanupFailureDiagnostic(Error('china_host_app_image_lock'), 'host_prepare').code, 'china_host_app_image_lock');
  let reads = 0;
  const untrusted = {}; Object.defineProperty(untrusted, 'message', {get() { reads++; throw Error('private'); }});
  assert.equal(terminalAppImageCleanupFailureDiagnostic(untrusted, 'host_prepare').code, 'operation_failed');
  assert.equal(reads, 0);
});
