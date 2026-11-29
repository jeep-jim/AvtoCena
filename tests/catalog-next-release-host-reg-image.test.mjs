import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {signRawGcS3Request} from '../scripts/lib/catalog-raw-gc-s3.mjs';

const hostFile = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
const packed = gzipSync(Buffer.from('PRIVATE_IMAGE_PAYLOAD\0'.repeat(3000)));
const packedHash = createHash('sha256').update(packed).digest('hex');
const signed = signRawGcS3Request({method: 'GET', host: 's3.regru.cloud',
  path: '/avtocena-staging-8120751/migration-staging/full-20261011/catalog/market-rebuild/v1/china/code-images/'
    + 'c'.repeat(40) + '/' + 'd'.repeat(32) + '/' + packedHash + '/image.tar.gz',
  body: '', headers: {'if-match': '"' + 'b'.repeat(32) + '"'}, region: 'us-east-1',
  accessKeyId: 'PRIVATE_ACCESS_KEY', secretAccessKey: 'PRIVATE_SYNTHETIC_SECRET', at: 1795968000000});
const capability = {amzDate: signed.headers['x-amz-date'],
  credential: 'PRIVATE_ACCESS_KEY/' + signed.headers['x-amz-date'].slice(0, 8) + '/us-east-1/s3/aws4_request',
  signature: signed.signature, etag: '"' + 'b'.repeat(32) + '"'};
const harness = String.raw`
import base64, copy, gzip, hmac, importlib.util, io, json, pathlib, signal, ssl, stat, sys, tempfile, time, types
spec = importlib.util.spec_from_file_location('china_host', sys.argv[1])
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
case = sys.argv[2]
real_monotonic, real_sleep = time.monotonic, time.sleep
epoch = 1795968000
clock = [epoch + 2]
m.time.time = lambda: clock[0]
issued = m.datetime.datetime.fromtimestamp(epoch, m.datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
source = json.loads(sys.argv[3])
assert source['amzDate'] == issued
raw = b'PRIVATE_IMAGE_PAYLOAD\x00' * 3000
packed = base64.b64decode(sys.argv[4], validate=True)
assert gzip.decompress(packed) == raw
connections, observations = [], []
behavior = {}

def forbidden(*args, **kwargs):
    raise AssertionError('real network or process forbidden')
m.socket.socket = forbidden
m.subprocess.run = forbidden

def refused(call, code):
    try:
        call()
    except m.ReleaseError as error:
        assert str(error) == 'china_host_' + code, str(error)
    else:
        raise AssertionError('required rejection: ' + code)

class Response:
    def __init__(self):
        self.status = behavior.get('status', 200)
        self.body = io.BytesIO(behavior.get('body', packed))
        self.closed = False
    def getheaders(self):
        return behavior.get('headers', [('Content-Length', str(len(packed))), ('ETag', source['etag'])])
    def read1(self, size):
        assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0), 'body has no total-duration alarm'
        if behavior.get('stall_body'):
            assert connections[-1].timeouts[-1] == 300
            raise TimeoutError('PRIVATE_IDLE_TIMEOUT')
        chunk = self.body.read(min(size, 97))
        if behavior.get('expire_body'):
            clock[0] = epoch + 901
        return chunk
    def read(self, *_):
        raise AssertionError('body must not aggregate multiple socket reads')
    def close(self):
        self.closed = True

class Connection:
    def __init__(self, host, port, *, timeout, context):
        assert host == 's3.regru.cloud' and port == 443
        assert 0 < timeout <= m.REG_IMAGE_IDLE_SECONDS
        assert context.check_hostname and context.verify_mode == ssl.CERT_REQUIRED
        self.response = Response()
        self.closed, self.requests, self.timeouts = False, [], []
        self.sock = types.SimpleNamespace(settimeout=self.timeouts.append)
        connections.append(self)
    def request(self, method, target, *, headers):
        self.requests.append((method, target, headers))
        # Independently reconstruct the Node signer's canonical request in
        # Python. A mismatched path, ETag, payload hash or signed-header list
        # would make the actual fixed REG GET signature invalid.
        names = ['host', 'if-match', 'x-amz-content-sha256', 'x-amz-date']
        canonical = '\n'.join([method, target, '', ''.join(key + ':' + headers[key] + '\n' for key in names),
                                ';'.join(names), m.sha(b'')])
        scope = issued[:8] + '/us-east-1/s3/aws4_request'
        string_to_sign = '\n'.join(['AWS4-HMAC-SHA256', issued, scope, m.sha(canonical.encode())])
        signing = b'AWS4PRIVATE_SYNTHETIC_SECRET'
        for part in (issued[:8], 'us-east-1', 's3', 'aws4_request'):
            signing = hmac.new(signing, part.encode(), m.hashlib.sha256).digest()
        assert hmac.new(signing, string_to_sign.encode(), m.hashlib.sha256).hexdigest() == source['signature']
        if behavior.get('request_failure'):
            raise OSError('PRIVATE_NETWORK_EXCEPTION')
    def getresponse(self):
        if behavior.get('stall_headers'):
            real_sleep(2)
        return self.response
    def close(self):
        self.closed = True
m.http.client.HTTPSConnection = Connection

with tempfile.TemporaryDirectory(prefix='reg-image-host-') as temporary:
    root = pathlib.Path(temporary)
    serial = [0]
    def host():
        serial[0] += 1
        h = m.Host.__new__(m.Host)
        h.plan = {'mode': 'code-update', 'runtimeSha': 'c' * 40, 'nonce': 'd' * 32,
                  'files': [{'name': 'image.tar', 'bytes': len(raw), 'sha256': m.sha(raw),
                             'compressedBytes': len(packed), 'compressedSha256': m.sha(packed)}]}
        h.directory = root / str(serial[0])
        h.directory.mkdir(mode=0o700)
        h.generation = h.directory / 'generation'
        h.generation.mkdir(mode=0o700)
        h.uploaded, h.candidate, h.switched, h.accepted = set(), None, False, False
        return h

    if case in ('success', 'local_verification'):
        h = host()
        prior_handler = signal.getsignal(signal.SIGALRM)
        if case == 'local_verification':
            original_open = m.gzip.open
            def local_open(*args, **kwargs):
                assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0)
                assert connections[-1].closed
                clock[0] = epoch + 901
                return original_open(*args, **kwargs)
            m.gzip.open = local_open
        result = h.upload_from_reg('image.tar', source, observations.append)
        assert result == {'file': 'image.tar', 'bytes': len(raw), 'verified': True}
        assert h.file_path('image.tar').read_bytes() == raw
        assert stat.S_IMODE(h.file_path('image.tar').stat().st_mode) == 0o400
        assert h.uploaded == {'image.tar'} and not (h.directory / 'image.tar.incoming.gz').exists()
        assert len(connections) == 1 and connections[0].closed and connections[0].response.closed
        method, target, headers = connections[0].requests[0]
        assert method == 'GET'
        assert target == '/avtocena-staging-8120751/migration-staging/full-20261011/catalog/market-rebuild/v1/china/code-images/' + \
            h.plan['runtimeSha'] + '/' + h.plan['nonce'] + '/' + m.sha(packed) + '/image.tar.gz'
        assert set(headers) == {'host', 'if-match', 'x-amz-content-sha256', 'x-amz-date', 'accept-encoding', 'authorization'}
        assert headers['host'] == 's3.regru.cloud' and headers['if-match'] == source['etag']
        assert headers['x-amz-content-sha256'] == m.sha(b'') and headers['accept-encoding'] == 'identity'
        assert headers['authorization'] == 'AWS4-HMAC-SHA256 Credential=' + source['credential'] + \
            ', SignedHeaders=host;if-match;x-amz-content-sha256;x-amz-date, Signature=' + source['signature']
        assert observations[0] == {'phase': 'receiving', 'receivedBytes': 0, 'expectedBytes': len(packed)}
        assert observations[-1] == {'phase': 'verifying', 'receivedBytes': len(packed), 'expectedBytes': len(packed)}
        assert 'PRIVATE' not in json.dumps(observations)
        assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0)
        assert signal.getsignal(signal.SIGALRM) == prior_handler
    elif case == 'capability':
        bad = [None, {}, {**source, 'url': 'https://private.invalid/'}, {**source, 'signature': 'PRIVATE'},
               {**source, 'etag': '"' + 'b' * 32 + '-2"'}, {**source, 'etag': source['etag'] + '\r\nPRIVATE: yes'},
               {**source, 'amzDate': '20261199T120000Z'}, {**source, 'amzDate': 'PRIVATE'},
               {**source, 'credential': 'PRIVATE\r\n/' + issued[:8] + '/us-east-1/s3/aws4_request'},
               {**source, 'credential': 'PRIVATE/' + issued[:8] + '/other/s3/aws4_request'}]
        for value in bad:
            refused(lambda: host().upload_from_reg('image.tar', value), 'reg_image_capability')
        for offset in (-61, 900):
            clock[0] = epoch + offset
            refused(lambda: host().upload_from_reg('image.tar', source), 'reg_image_expired')
        clock[0] = epoch + 2
        for patch in ({'mode': 'generation-update'}, {'mode': None}):
            h = host(); h.plan.update(patch)
            refused(lambda: h.upload_from_reg('image.tar', source), 'reg_image_scope')
        for attribute, value in [('candidate', 'candidate'), ('switched', True), ('accepted', True), ('uploaded', {'image.tar'})]:
            h = host(); setattr(h, attribute, value)
            refused(lambda: h.upload_from_reg('image.tar', source), 'reg_image_scope')
        for name in ('GENERATION.json', '../image.tar'):
            refused(lambda: host().upload_from_reg(name, source), 'reg_image_scope')
        assert connections == []
        # Slash belongs to the existing REG access-key alphabet; split the
        # fixed signing suffix rather than accepting a foreign scope.
        value = {**source, 'credential': 'key/with+slash=' + '/' + issued[:8] + '/us-east-1/s3/aws4_request'}
        assert m.checked_reg_image_source(host().plan, value)[1]['authorization'].startswith('AWS4-HMAC-SHA256 ')
    elif case == 'response':
        for status in (301, 302, 403, 404, 412, 500):
            behavior.clear(); behavior['status'] = status
            refused(lambda: host().upload_from_reg('image.tar', source), 'reg_image_http')
        valid = [('content-length', str(len(packed))), ('etag', source['etag'])]
        headers = [[], [('content-length', str(len(packed) + 1)), ('etag', source['etag'])],
                   [('content-length', str(len(packed))), ('etag', '"' + '0' * 32 + '"')],
                   valid + [('Content-Length', str(len(packed)))], valid + [('content-encoding', 'gzip')],
                   valid + [('transfer-encoding', 'chunked')], valid + [('content-range', 'bytes 0-1/2')],
                   valid + [('location', 'https://private.invalid/')]]
        for value in headers:
            behavior.clear(); behavior['headers'] = value
            refused(lambda: host().upload_from_reg('image.tar', source), 'reg_image_headers')
        behavior.clear(); behavior['request_failure'] = True
        refused(lambda: host().upload_from_reg('image.tar', source), 'reg_image_transport')
        assert all(c.closed and len(c.requests) == 1 for c in connections)
        assert not list(root.rglob('*.incoming.gz'))
    elif case == 'integrity':
        for mode, code in [('empty', 'upload_incomplete'), ('truncated', 'upload_incomplete'),
                           ('compressed', 'upload_checksum'), ('decoded_size', 'decoded_size'), ('decoded_hash', 'decoded_checksum')]:
            h = host(); behavior.clear()
            if mode == 'empty': behavior['body'] = b''
            if mode == 'truncated': behavior['body'] = packed[:-1]
            if mode == 'compressed': behavior['body'] = b'X' + packed[1:]
            if mode == 'decoded_size': h.plan['files'][0]['bytes'] -= 1
            if mode == 'decoded_hash': h.plan['files'][0]['sha256'] = '0' * 64
            refused(lambda: h.upload_from_reg('image.tar', source), code)
            assert h.uploaded == set() and not h.candidate and not h.switched and not h.accepted
        assert all(c.closed and c.response.closed for c in connections)
    elif case in ('header_deadline', 'body_idle'):
        # The fake header socket produces no timeout: the real absolute alarm
        # must interrupt it. Body timeout instead comes only from the 5m socket
        # idle contract; signature expiry is not a total body-duration limit.
        if case == 'header_deadline': m.REG_IMAGE_HEADERS_SECONDS = 0.05
        behavior['stall_headers' if case == 'header_deadline' else 'stall_body'] = True
        h = host(); before = real_monotonic(); prior_handler = signal.getsignal(signal.SIGALRM)
        refused(lambda: h.upload_from_reg('image.tar', source),
                'reg_image_deadline' if case == 'header_deadline' else 'reg_image_idle_timeout')
        assert real_monotonic() - before < 1
        assert connections[-1].closed and connections[-1].response.closed == (case == 'body_idle')
        assert h.uploaded == set()
        assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0)
        assert signal.getsignal(signal.SIGALRM) == prior_handler
    elif case == 'progressing_expiry':
        behavior['expire_body'] = True
        h = host()
        result = h.upload_from_reg('image.tar', source, observations.append)
        assert result == {'file': 'image.tar', 'bytes': len(raw), 'verified': True}
        assert clock[0] > epoch + m.REG_IMAGE_MAX_AGE_SECONDS
        assert h.uploaded == {'image.tar'} and connections[-1].closed
        assert observations[1]['phase'] == 'receiving' and observations[1]['receivedBytes'] > 0
        assert h.file_path('image.tar').read_bytes() == raw
        assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0)
    elif case == 'existing_alarm':
        signal.setitimer(signal.ITIMER_REAL, 5)
        try:
            refused(lambda: host().upload_from_reg('image.tar', source), 'reg_image_deadline_state')
            assert signal.getitimer(signal.ITIMER_REAL)[0] > 0 and not connections
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
    elif case == 'protocol':
        h = host(); h.lock = None; h.cleanup = lambda: None
        wire = (m.json_bytes({'id': 1, 'method': 'init', 'params': {'plan': {}}}) + b'\n' +
                m.json_bytes({'id': 2, 'method': 'upload', 'params': {'name': 'image.tar', 'regSource': source}}) + b'\n' +
                m.json_bytes({'id': 3, 'method': 'close'}) + b'\n')
        m.Host = lambda plan: h
        previous_input, previous_output = sys.stdin, sys.stdout
        sys.stdin, sys.stdout = types.SimpleNamespace(buffer=io.BytesIO(wire)), io.StringIO()
        try:
            m.main(); output = sys.stdout.getvalue()
        finally:
            sys.stdin, sys.stdout = previous_input, previous_output
        replies = [json.loads(line) for line in output.splitlines()]
        assert {'kind': 'upload-ready', 'id': 2} in replies
        assert replies[-2] == {'kind': 'result', 'id': 2, 'value': {'file': 'image.tar', 'bytes': len(raw), 'verified': True}}
        assert replies[-1] == {'kind': 'result', 'id': 3, 'value': {'closed': True, 'accepted': False}}
        assert 'PRIVATE' not in output and source['signature'] not in output and source['credential'] not in output
        assert h.file_path('image.tar').read_bytes() == raw and len(connections) == 1
    else:
        raise AssertionError('unknown test')
    print(json.dumps({'case': case, 'passed': True}))
`;

for (const [name, description] of [
  ['success', 'uses the fixed TLS GET and preserves compressed, raw and disk readback verification'],
  ['capability', 'rejects unbound, expired or expanded capabilities before any connection'],
  ['response', 'refuses redirects, wrong objects, ambiguous headers, encodings and transport errors'],
  ['integrity', 'never accepts a truncated, corrupt or wrongly sized image'],
  ['header_deadline', 'interrupts stalled headers at the absolute five-minute connection deadline'],
  ['body_idle', 'ends an idle body through the five-minute socket timeout'],
  ['progressing_expiry', 'keeps real byte progress alive after the initial signature ages past fifteen minutes'],
  ['existing_alarm', 'never replaces an existing operation deadline'],
  ['local_verification', 'keeps local verification independent of the completed download deadline'],
  ['protocol', 'frames REG progress without consuming the following SSH command or leaking the signature'],
]) {
  test('REG image host ' + description, () => {
    const result = spawnSync('python3', ['-I', '-B', '-c', harness, hostFile, name,
      JSON.stringify(capability), packed.toString('base64')], {encoding: 'utf8', timeout: 10000});
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.deepEqual(JSON.parse(result.stdout), {case: name, passed: true});
  });
}
