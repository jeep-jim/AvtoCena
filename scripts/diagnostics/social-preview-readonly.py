#!/usr/bin/env python3
"""Bounded read-only Nginx observation; emits no request URL, IP, UA or config text."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import os
import stat
import select
import time
import sys

MAX_LOG_BYTES = 4 * 1024 * 1024
MAX_LOG_LINES = 20000
MAX_CONFIG_BYTES = 1024 * 1024
MAX_REPORT_BYTES = 65536
NOW = datetime.now(timezone.utc)

def bounded_tail(path):
    try:
        descriptor = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
        if not stat.S_ISREG(os.fstat(descriptor).st_mode):
            os.close(descriptor)
            return [], {'available': False, 'reason': 'not_regular'}
        with os.fdopen(descriptor, 'rb') as stream:
            stream.seek(0, 2)
            total = stream.tell()
            start = max(0, total - MAX_LOG_BYTES)
            stream.seek(start)
            raw = stream.read(MAX_LOG_BYTES)
        if start:
            raw = raw.partition(b'\n')[2]
        return raw.decode('utf-8', errors='replace').splitlines()[-MAX_LOG_LINES:], {'available': True, 'fileBytes': total, 'sampledBytes': len(raw), 'bounded': start > 0}
    except (OSError, ValueError):
        return [], {'available': False}

def route(path):
    path = path.split('?', 1)[0]
    if re.fullmatch(r'/s/[A-Za-z0-9_-]{16}', path):
        return 'short_link'
    if re.fullmatch(r'/api/dealers/[A-Za-z0-9_-]+/media/[a-f0-9-]{36}', path) or path.startswith('/api/dealers/social-image/'):
        return 'dealer_image'
    if path.startswith('/api/catalog/photo/'):
        return 'vehicle_image'
    if path == '/robots.txt':
        return 'robots'
    return 'other'

def agent(value):
    for name, pattern in [('telegram', r'TelegramBot'), ('twitter', r'TwitterBot'), ('whatsapp', r'WhatsApp'), ('max_label', r'\bMAX\b|MaxBot'), ('other_social', r'facebookexternalhit|Facebot|Viber|TamTam|OdklBot|vkbot|vkShare')]:
        if re.search(pattern, value, re.I):
            return name
    return 'other'

def access_summary(lines, now=NOW):
    accepted = 0
    unknown = 0
    discarded = 0
    rows = Counter()
    first = None
    last = None
    for line in lines:
        match = re.search(r'\[([^]]+)\]\s+"([A-Z]+)\s+(\S+)\s+[^"\n]+"\s+([1-5][0-9]{2})\s+(?:[0-9]+|-)\s+"[^"\n]*"\s+"([^"\n]*)"', line)
        if not match:
            unknown += 1
            continue
        stamp, method, target, status, ua = match.groups()
        try:
            observed = datetime.strptime(stamp, '%d/%b/%Y:%H:%M:%S %z').astimezone(timezone.utc)
        except ValueError:
            unknown += 1
            continue
        if not now - timedelta(hours=3) <= observed <= now + timedelta(minutes=1):
            discarded += 1
            continue
        accepted += 1
        first = min(first, observed) if first else observed
        last = max(last, observed) if last else observed
        category = route(target)
        kind = agent(ua)
        if category != 'other' or kind != 'other':
            rows[(kind, category, status)] += 1
    return {'parsedInWindow': accepted, 'unparsedLines': unknown, 'outsideWindow': discarded,
            'firstAt': first.isoformat() if first else None, 'lastAt': last.isoformat() if last else None,
            'groups': [{'agentClass': a, 'routeClass': r, 'status': int(s), 'count': n} for (a, r, s), n in sorted(rows.items())[:256]],
            'groupsOmitted': max(0, len(rows) - 256)}

def config_summary(raw):
    text = '\n'.join(line for line in raw.decode('utf-8', errors='replace').splitlines() if not line.lstrip().startswith('#'))
    social = re.search(r'map\s+\$http_user_agent\s+\$ac_social_preview_budget\s*\{([^}]+)\}', text, re.S)
    robots = re.search(r'map\s+\$http_user_agent\s+\$ac_catalog_robot\s*\{([^}]+)\}', text, re.S)
    rate = re.search(r'limit_req_zone\s+\$ac_social_preview_budget\s+zone=avtocena_social_previews:[^;]+\s+rate=([0-9]+r/[sm]);', text)
    connection = re.search(r'limit_conn\s+avtocena_social_connections\s+([0-9]+);', text)
    burst = re.search(r'limit_req\s+zone=avtocena_social_previews\s+burst=([0-9]+)\b', text)
    return {'configRead': True, 'configBytes': len(raw), 'configSha256': sha256(raw).hexdigest(),
            'configurationScope': 'expanded-on-disk-configuration', 'runningWorkerConfigurationIndependentlyProven': False,
            'publicServerNamePresent': bool(re.search(r'(?m)^\s*server_name\s+[^;]*\bavtocena\.com\b', text)),
            'someAccessLogOff': bool(re.search(r'\baccess_log\s+off\s*;', text)),
            'someAccessLogEnabled': bool(re.search(r'\baccess_log\s+(?!off\s*;)[^;\n]+;', text)),
            'telegramInSocialMap': bool(social and 'TelegramBot' in social.group(1)),
            'socialKeyUsesConnectionAddress': bool(social and '$binary_remote_addr' in social.group(1)),
            'telegramExcludedFromCatalogRobotMap': bool(robots and re.search(r'[^;\n]*TelegramBot[^;\n]*\s+0;', robots.group(1))),
            'socialRate': rate.group(1) if rate else None, 'socialConnectionLimit': int(connection.group(1)) if connection else None,
            'socialBurst': int(burst.group(1)) if burst else None,
            'socialRequestsNodelay': bool(re.search(r'limit_req\s+zone=avtocena_social_previews[^;]*\bnodelay\s*;', text)),
            'limitRequestStatus': sorted(set(int(v) for v in re.findall(r'(?m)^\s*limit_req_status\s+([1-5][0-9]{2})\s*;', text))),
            'limitConnectionStatus': sorted(set(int(v) for v in re.findall(r'(?m)^\s*limit_conn_status\s+([1-5][0-9]{2})\s*;', text))),
            'proxyBuffering': sorted(set(re.findall(r'(?m)^\s*proxy_buffering\s+(on|off)\s*;', text))),
            'proxyCacheConfigured': bool(re.search(r'(?m)^\s*proxy_cache\s+(?!off\s*;)[^;\n]+;', text)),
            'proxyCacheExplicitlyOff': bool(re.search(r'(?m)^\s*proxy_cache\s+off\s*;', text)),
            'proxyCacheValidity': re.findall(r'(?m)^\s*proxy_cache_valid\s+((?:(?:any|[1-5][0-9]{2})\s+)*(?:[0-9]+[smhdwy]?)+)\s*;', text)[:20],
            'proxyReadTimeouts': sorted(set(re.findall(r'(?m)^\s*proxy_read_timeout\s+([0-9]+(?:ms|[smhdwy])?)\s*;', text))),
            'namedOwnerCrawlerBlockPresent': 'ac_owner_blocked_crawler' in text,
            'ipv6TlsListenerPresent': bool(re.search(r'\blisten\s+\[::\]:443\b', text))}

def read_config():
    # nginx -T only inspects configuration; its diagnostics are discarded locally.
    # The parent process stops reads at the byte and wall-clock bounds.
    process = None
    chunks = []
    size = 0
    try:
        process = subprocess.Popen(['/usr/sbin/nginx', '-T'], stdin=subprocess.DEVNULL,
                                   stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 8
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return None
            ready, _, _ = select.select([process.stdout], [], [], remaining)
            if not ready:
                return None
            chunk = os.read(process.stdout.fileno(), min(65536, MAX_CONFIG_BYTES + 1 - size))
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_CONFIG_BYTES:
                return None
            chunks.append(chunk)
        if process.wait(timeout=max(.01, deadline - time.monotonic())) != 0:
            return None
        return b''.join(chunks)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None
    finally:
        if process is not None:
            if process.poll() is None:
                process.kill()
            process.wait(timeout=2)
            if process.stdout is not None:
                process.stdout.close()

def error_summary(lines, now=NOW):
    selected = []
    unparsed = 0
    for line in lines:
        try:
            stamp = datetime.strptime(line[:19], '%Y/%m/%d %H:%M:%S').astimezone(timezone.utc)
        except ValueError:
            unparsed += 1
            continue
        if now - timedelta(hours=3) <= stamp <= now + timedelta(minutes=1):
            selected.append(line)
    patterns = ['upstream timed out', 'upstream prematurely closed', 'upstream sent too big header', 'connect() failed', 'SSL_do_handshake() failed', 'limiting requests', 'limiting connections']
    return {'linesInWindow': len(selected), 'unparsedLines': unparsed,
            'categories': {p: sum(p in line for line in selected) for p in patterns},
            'publicRouteCategories': {p: sum(p in line and re.search(r'request: "(?:GET|HEAD) /(?:s/|api/dealers/)', line) is not None for line in selected) for p in patterns}}

def main():
    if len(sys.argv) != 1:
        raise ValueError('arguments_not_allowed')
    report = {'version': 1, 'kind': 'telegram-preview-host-readonly-v1', 'checkedAt': NOW.isoformat(),
              'completed': True, 'causeEstablished': False, 'windowHours': 3,
              'maximumBytesPerLog': MAX_LOG_BYTES, 'maximumLinesPerLog': MAX_LOG_LINES,
              'requestsIssued': 0, 'messagesSent': 0, 'configWrites': 0, 'reloads': 0,
              'loggingEnabledByObserver': False, 'rawCustomerDataPrinted': False,
              'actualTelegramBackendIdentityVerified': False}
    config = read_config()
    report['nginx'] = config_summary(config) if config is not None else {'configRead': False}
    lines, summary = bounded_tail('/var/log/nginx/access.log')
    report['access'] = {**summary, **access_summary(lines)}
    lines, summary = bounded_tail('/var/log/nginx/error.log')
    report['errors'] = {**summary, **error_summary(lines)}
    report['limits'] = [
        'A missing, disabled, custom-format or truncated log cannot prove a crawler did not request the site.',
        'User-Agent classes are unverified claims; they do not prove Telegram network ownership.',
        'Standard access.log and error.log are bounded samples; no custom log file is discovered or opened.',
        'Configuration facts summarize the expanded on-disk configuration; server/location inheritance and running-worker bytes are not proven.',
        'No admission, firewall, cache or rate policy is changed; no message or source request is issued.',
    ]
    encoded = json.dumps(report, ensure_ascii=False, indent=2)
    if len(encoded.encode()) > MAX_REPORT_BYTES:
        raise ValueError('report_limit')
    print(encoded)

if __name__ == '__main__':
    try:
        main()
    except Exception:
        print(json.dumps({'version': 1, 'kind': 'telegram-preview-host-readonly-v1', 'completed': False, 'error': 'bounded_observation_unavailable'}))
        raise SystemExit(1)
