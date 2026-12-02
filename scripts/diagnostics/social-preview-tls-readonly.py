#!/usr/bin/env python3
"""One public DNS lookup and bounded certificate-verified TLS handshakes; no HTTP."""
from datetime import datetime, timezone
import ipaddress
import json
import os
import select
import socket
import ssl
import subprocess
import sys
import time

HOST = 'avtocena.com'
EXPECTED_ORIGIN_V4 = '151.248.113.177'
MAX_DNS_BYTES = 4096
DNS_TIMEOUT_SECONDS = 8
HANDSHAKE_TIMEOUT_SECONDS = 5
MAX_REPORT_BYTES = 16384
DNS_CODE = '''import json,socket
try:
 rows=socket.getaddrinfo('avtocena.com',443,family=socket.AF_UNSPEC,type=socket.SOCK_STREAM,proto=socket.IPPROTO_TCP,flags=0)
 print(json.dumps({'v4':sorted({r[4][0] for r in rows if r[0]==socket.AF_INET}),'v6':sorted({r[4][0] for r in rows if r[0]==socket.AF_INET6})}))
except socket.gaierror as error:
 print(json.dumps({'errorNumber':error.errno}))
'''


def dns_stdout():
    process = None
    chunks = []
    size = 0
    try:
        process = subprocess.Popen(['/usr/bin/python3', '-I', '-B', '-c', DNS_CODE],
                                   stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + DNS_TIMEOUT_SECONDS
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return None, 'deadline'
            ready, _, _ = select.select([process.stdout], [], [], remaining)
            if not ready:
                return None, 'deadline'
            chunk = os.read(process.stdout.fileno(), min(4096, MAX_DNS_BYTES + 1 - size))
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_DNS_BYTES:
                return None, 'byte_limit'
            chunks.append(chunk)
        if process.wait(timeout=max(.01, deadline - time.monotonic())) != 0:
            return None, 'resolver_process'
        return b''.join(chunks), None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None, 'resolver_process'
    finally:
        if process is not None:
            if process.poll() is None:
                process.kill()
            process.wait(timeout=2)
            if process.stdout is not None:
                process.stdout.close()


def read_dns():
    raw, error = dns_stdout()
    if raw is None:
        return None, {'resolved': False, 'errorClass': error}
    try:
        value = json.loads(raw)
        if isinstance(value, dict) and type(value.get('errorNumber')) is int:
            return None, {'resolved': False, 'errorClass': 'resolver', 'errorNumber': value['errorNumber']}
        if not isinstance(value, dict) or set(value) != {'v4', 'v6'}:
            raise ValueError('invalid_dns_shape')
        addresses = {}
        excluded = 0
        counts = {}
        for name, version in [('v4', 4), ('v6', 6)]:
            values = value[name]
            if not isinstance(values, list) or len(values) > 64:
                raise ValueError('invalid_dns_values')
            parsed = {ipaddress.ip_address(item) for item in values if isinstance(item, str)}
            if len(parsed) != len(set(values)) or any(address.version != version for address in parsed):
                raise ValueError('invalid_dns_family')
            counts[name] = len(parsed)
            # A public-site observation must not become a private-network connection.
            public = sorted(address for address in parsed if address.is_global)
            excluded += len(parsed) - len(public)
            addresses[name] = [str(address) for address in public]
        return addresses, {'resolved': True, 'ipv4Count': counts['v4'], 'ipv6Count': counts['v6'],
                           'nonPublicAddressesExcluded': excluded,
                           'ipv4MatchesKnownOrigin': counts['v4'] == 1 and addresses['v4'] == [EXPECTED_ORIGIN_V4]}
    except (TypeError, ValueError, UnicodeError):
        return None, {'resolved': False, 'errorClass': 'invalid_resolver_output'}


def handshake(address, family, tls_version):
    result = {'addressFamily': 'ipv4' if family == socket.AF_INET else 'ipv6',
              'requestedTLS': tls_version, 'httpRequests': 0, 'tcpConnected': False, 'tlsStarted': False}
    started = time.monotonic()
    phase = 'tls_context'
    tcp_started = tcp_finished = tls_started = None
    try:
        context = ssl.create_default_context()
        context.check_hostname = True
        context.verify_mode = ssl.CERT_REQUIRED
        context.set_alpn_protocols(['http/1.1'])
        if tls_version == 'TLS1.2':
            context.minimum_version = ssl.TLSVersion.TLSv1_2
            context.maximum_version = ssl.TLSVersion.TLSv1_2
        phase = 'socket_setup'
        with socket.socket(family, socket.SOCK_STREAM) as raw:
            remaining = HANDSHAKE_TIMEOUT_SECONDS - (time.monotonic() - started)
            if remaining <= 0:
                raise TimeoutError()
            raw.settimeout(remaining)
            destination = (address, 443) if family == socket.AF_INET else (address, 443, 0, 0)
            phase = 'tcp_connect'
            tcp_started = time.monotonic()
            raw.connect(destination)
            tcp_finished = time.monotonic()
            result['tcpConnected'] = True
            # Connect and handshake together have a five-second deadline.
            phase = 'tls_budget'
            remaining = HANDSHAKE_TIMEOUT_SECONDS - (time.monotonic() - started)
            if remaining <= 0:
                raise TimeoutError()
            raw.settimeout(remaining)
            phase = 'tls_handshake'
            tls_started = time.monotonic()
            result['tlsStarted'] = True
            with context.wrap_socket(raw, server_hostname=HOST) as connection:
                certificate = connection.getpeercert()
                result.update({'connected': True, 'certificateChainVerified': True, 'hostnameVerified': True,
                               'negotiatedTLS': connection.version(), 'negotiatedALPN': connection.selected_alpn_protocol(),
                               'certificateNotBefore': certificate.get('notBefore'), 'certificateNotAfter': certificate.get('notAfter')})
    except ssl.SSLCertVerificationError as error:
        result.update({'connected': False, 'errorClass': 'certificate_verification', 'verificationCode': error.verify_code})
    except ssl.SSLError:
        result.update({'connected': False, 'errorClass': 'tls'})
    except TimeoutError:
        result.update({'connected': False, 'errorClass': 'timeout'})
    except OSError as error:
        result.update({'connected': False, 'errorClass': 'connection', 'errorNumber': error.errno})
    finished = time.monotonic()
    if not result['connected']:
        result['failurePhase'] = phase
    if tcp_started is not None:
        result['tcpConnectSeconds'] = round((tcp_finished if tcp_finished is not None else finished) - tcp_started, 3)
    if tls_started is not None:
        result['tlsHandshakeSeconds'] = round(finished - tls_started, 3)
    result['elapsedSeconds'] = round(finished - started, 3)
    return result


def observe():
    started = datetime.now(timezone.utc).isoformat()
    addresses, dns = read_dns()
    connections = []
    if addresses is not None:
        for name, family in [('v4', socket.AF_INET), ('v6', socket.AF_INET6)]:
            for tls_version in ['default', 'TLS1.2'] if addresses[name] else []:
                connections.append(handshake(addresses[name][0], family, tls_version))
    return {'version': 1, 'kind': 'social-preview-tls-readonly-v1', 'completed': True,
            'startedAt': started, 'finishedAt': datetime.now(timezone.utc).isoformat(), 'host': HOST,
            'dnsScope': 'github-runner-system-resolver', 'dnsLookupAttempts': 1, 'dns': dns,
            'tlsHandshakeAttempts': len(connections), 'maximumHandshakes': 4,
            'maximumSecondsPerHandshake': HANDSHAKE_TIMEOUT_SECONDS, 'connections': connections,
            'httpRequests': 0, 'messagesSent': 0, 'cookiesSent': 0, 'configWrites': 0, 'retries': 0,
            'hostSshConnections': 0, 'actualTelegramBackendIdentityVerified': False, 'causeEstablished': False,
            'limits': ['One address per family, two TLS modes, no retry, and no HTTP/application request.',
                       'DNS and connectivity are observed from the runner, not from Telegram infrastructure.',
                       'A family absent from this resolver result does not establish globally identical DNS answers.',
                       'A runner connection failure alone does not establish that the website is unreachable from Telegram.']}


if __name__ == '__main__':
    try:
        if len(sys.argv) != 1:
            raise ValueError('arguments_not_allowed')
        encoded = json.dumps(observe(), ensure_ascii=False, indent=2)
        if len(encoded.encode()) > MAX_REPORT_BYTES:
            raise ValueError('report_limit')
        print(encoded)
    except Exception:
        print(json.dumps({'version': 1, 'kind': 'social-preview-tls-readonly-v1', 'completed': False, 'error': 'bounded_observation_unavailable'}))
        raise SystemExit(1)
