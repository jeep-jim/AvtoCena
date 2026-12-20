"""Exact C6 private candidate gate; embedded verbatim in release-host.py.

No entry point, source refresh, alternate authentication or caller-selected URL.
The surrounding host owns the candidate, retained snapshot, lease and rollback.
"""

import ipaddress as jcw_ipaddress
from html.parser import HTMLParser as JcwHtmlParser

JAPAN_CANDIDATE_WARMUP_POLICY = 'japan-private-candidate-count-v1'
# The runtime's exact filtered projection owns a 30-minute source window.
# Leave three bounded minutes for the final COUNT/LIST/seal reads, without
# rearming SSR or adding any supplier request.
JAPAN_CANDIDATE_WARMUP_SECONDS = 33 * 60
JAPAN_CANDIDATE_HTTP_SECONDS = {'ssr':45, 'count':15, 'list':30}
JAPAN_CANDIDATE_CALL_SECONDS = 75
JAPAN_CANDIDATE_MAX_BYTES = 20 * 1024 * 1024
JAPAN_CANDIDATE_BASE_QUERY_HASH = sha(json_bytes({'city':'Новокузнецк','drive':'awd','market':'japan'}))


class _JapanCandidateOptionalDeadline(BaseException):
    pass


def japan_candidate_optional(operation):
    """Bound optional proc observation without masking cancellation or gates."""
    remaining, interval = signal.getitimer(signal.ITIMER_REAL)
    if interval != 0 or 0 < remaining < 0.6:
        return None
    previous = signal.getsignal(signal.SIGALRM)
    started = time.monotonic()
    result = None
    original_error = None
    def restore():
        signal.setitimer(signal.ITIMER_REAL,0)
        signal.signal(signal.SIGALRM,previous)
        if remaining > 0:
            signal.setitimer(signal.ITIMER_REAL,max(0.001,remaining-(time.monotonic()-started)))
    try:
        try:
            signal.signal(signal.SIGALRM,lambda *_: (_ for _ in ()).throw(_JapanCandidateOptionalDeadline()))
            signal.setitimer(signal.ITIMER_REAL,0.5)
            result = operation()
        except BaseException as error:
            original_error = error
        finally:
            restore()
    except _JapanCandidateOptionalDeadline:
        # A one-shot optional alarm may arrive during its own cleanup. Retry
        # restoration, preserving any earlier TERM/HUP/control exception.
        restore()
        if original_error is None:
            original_error = _JapanCandidateOptionalDeadline()
    if isinstance(original_error,ReleaseError):
        raise original_error
    if isinstance(original_error,(_JapanCandidateOptionalDeadline,Exception)):
        return None
    if original_error is not None:
        raise original_error
    return result


def japan_candidate_sample(state, phase, force=False):
    now = time.monotonic()
    if not force and now - state.get('sampledAt',-1000) < 30:
        return
    observation = japan_candidate_optional(lambda:jpc_snapshot(state.get('procSeal')))
    sample = {'phase':phase, 'checkedAt':japan_candidate_time(),
        'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'state':observation.get('state','unavailable') if isinstance(observation,dict) else 'unavailable',
        'observation':observation}
    samples = state.setdefault('samples',[])
    samples.append(sample)
    if len(samples) > 9:
        del samples[1]
    state['sampledAt'] = now


def japan_candidate_failure(state, plan, step, error):
    code = str(error) if isinstance(error,ReleaseError) else 'china_host_operation_failed'
    if not (re.fullmatch(r'china_host_japan_candidate_[a-z_]+',code) or code in
            ('china_host_candidate_changed','china_host_retained_changed','china_host_ingress_changed',
             'china_host_health_identity','china_host_http_response','china_host_terminated','china_host_disconnected')):
        code = 'china_host_operation_failed'
    return {'version':1, 'kind':'japan-candidate-failure-v1', 'policy':JAPAN_CANDIDATE_WARMUP_POLICY,
        'runtimeSha':plan['runtimeSha'], 'controllerSha':plan['controllerSha'], 'imageId':plan['imageId'],
        'nonceSha256':sha(plan['nonce'].encode()), 'candidateSha256':state.get('candidateSha256'),
        'step':step, 'failedAt':japan_candidate_time(), 'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'errorCode':code, 'ingressSwitched':False, 'samples':copy.deepcopy(state.get('samples',[]))}


def japan_candidate_observation(state, plan, step):
    return {'version':1, 'kind':'japan-candidate-observation-v1', 'policy':JAPAN_CANDIDATE_WARMUP_POLICY,
        'runtimeSha':plan['runtimeSha'], 'controllerSha':plan['controllerSha'], 'imageId':plan['imageId'],
        'nonceSha256':sha(plan['nonce'].encode()), 'candidateSha256':state.get('candidateSha256'),
        'step':step, 'observedAt':japan_candidate_time(), 'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'ingressSwitched':False, 'samples':copy.deepcopy(state.get('samples',[]))}


def japan_candidate_policy(plan):
    return japan_combined_identity(plan) and \
        plan.get('japanCandidateWarmupPolicy') == JAPAN_CANDIDATE_WARMUP_POLICY


def japan_candidate_time():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def japan_candidate_query_hash(lane):
    need(lane in ('combined', 'base'), 'japan_candidate_lane')
    return JAPAN_COMBINED_QUERY_HASH if lane == 'combined' else JAPAN_CANDIDATE_BASE_QUERY_HASH


def japan_candidate_route(lane, kind):
    need(lane in ('combined', 'base') and kind in ('ssr', 'count', 'list'), 'japan_candidate_route')
    if kind == 'count':
        return japan_combined_count_url() if lane == 'combined' else japan_drive_scalar_count_url()
    query = [('drive', 'awd')]
    if lane == 'combined':
        query += [('powerTo', '160'), ('hideSanctioned', '1')]
    query += [('city', 'Новокузнецк')]
    if kind == 'list':
        query += [('market', 'japan'), ('pageSize', '24'), ('page', '1')]
    return ('/cars/japan?' if kind == 'ssr' else '/api/catalog/search?') + urlencode(query)


def japan_candidate_http(port, route, kind):
    """One fixed ordinary GET; bounded body and total wall-clock read time."""
    need(type(port) is int and 3004 <= port <= 3010 and kind in ('ssr','count','list')
         and route in {japan_candidate_route(lane, kind) for lane in ('combined','base')}, 'japan_candidate_http_scope')
    # Same authenticated SSH-proxy provenance as the reviewed performance
    # helper. Never use a chosen visitor, server address or loopback identity.
    peer_fields = os.environ.get('SSH_CONNECTION', '').split()
    need(len(peer_fields) == 4, 'japan_candidate_peer_missing')
    try:
        peer = jcw_ipaddress.ip_address(peer_fields[0])
    except ValueError:
        raise ReleaseError('china_host_japan_candidate_peer_invalid') from None
    need(peer.is_global, 'japan_candidate_peer_not_public')
    deadline = time.monotonic() + JAPAN_CANDIDATE_HTTP_SECONDS[kind]
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=JAPAN_CANDIDATE_HTTP_SECONDS[kind])
    try:
        connection.request('GET', route, headers={'Host':'avtocena.com', 'Accept':'text/html' if kind == 'ssr' else 'application/json',
                                                 'Accept-Encoding':'identity', 'Connection':'close', 'X-Real-IP':str(peer)})
        response = connection.getresponse()
        expected_mime = 'text/html' if kind == 'ssr' else 'application/json'
        need(response.status == 200 and response.getheader('Content-Type','').split(';',1)[0].strip().lower() == expected_mime
             and response.getheader('Content-Encoding','identity').lower() == 'identity', 'japan_candidate_http_response')
        chunks, size = [], 0
        while True:
            if response.isclosed():
                break
            remaining = deadline - time.monotonic()
            need(remaining > 0, 'japan_candidate_http_deadline')
            sock = connection.sock or getattr(getattr(response.fp, 'raw', None), '_sock', None)
            need(sock is not None, 'japan_candidate_http_socket')
            sock.settimeout(remaining)
            chunk = response.read1(min(64 * 1024, JAPAN_CANDIDATE_MAX_BYTES + 1 - size))
            if not chunk:
                break
            chunks.append(chunk); size += len(chunk)
            need(size <= JAPAN_CANDIDATE_MAX_BYTES, 'japan_candidate_http_size')
        need(size > 0 and time.monotonic() <= deadline, 'japan_candidate_http_deadline')
        raw = b''.join(chunks)
        return raw, {'httpStatus':200, 'mimeCategory':'html' if kind == 'ssr' else 'json',
                     'bodySha256':sha(raw), 'bytes':len(raw)}
    except (TimeoutError, socket.timeout):
        raise ReleaseError('china_host_japan_candidate_http_deadline') from None
    finally:
        connection.close()


def japan_candidate_ssr(raw):
    # The native main annotation exposes actual SSR errors without parsing a
    # Flight stream, inventing a ticket, or disclosing response text.
    class Parser(JcwHtmlParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.catalogs = []
        def handle_starttag(self, tag, attrs):
            values = dict(attrs)
            if tag == 'main' and 'ac-ajes-catalog' in values.get('class','').split():
                need(len(values) == len(attrs), 'japan_candidate_ssr_attributes')
                self.catalogs.append(values)
    parser = Parser()
    try:
        parser.feed(raw.decode('utf-8')); parser.close()
    except (ValueError,UnicodeError):
        raise ReleaseError('china_host_japan_candidate_ssr_html') from None
    need(len(parser.catalogs) == 1, 'japan_candidate_ssr_catalog')
    attrs = parser.catalogs[0]
    need(not attrs.get('data-japan-result-error') and all(attrs.get(key) in (None,'false','') for key in
         ('data-japan-refresh-required','data-japan-result-partial','data-japan-result-stale')), 'japan_candidate_ssr_failure')
    annotation = attrs.get('data-japan-source-receipts')
    need(isinstance(annotation,str) and len(annotation.encode()) <= 8192, 'japan_candidate_ssr_evidence')
    try:
        evidence = json.loads(annotation)
    except ValueError:
        raise ReleaseError('china_host_japan_candidate_ssr_evidence') from None
    need(isinstance(evidence,dict) and evidence.get('version') == 1 and evidence.get('page') == 1
         and evidence.get('afterSha256') == sha(b'') and evidence.get('omitted') == 0
         and isinstance(evidence.get('receipts'),list) and 0 < len(evidence['receipts']) <= 8
         and all(isinstance(row,dict) and row.get('kind') == 'list' and row.get('table') == 'stats'
             and row.get('outcome') == 'fresh' and row.get('reason') != 'visitor_restricted' for row in evidence['receipts']),
         'japan_candidate_ssr_evidence')


def japan_candidate_fresh_count(count, lane, checked_at):
    """Same redacted exact-count contract as C5, without browser API counters."""
    try:
        if lane == 'combined':
            valid = japan_combined_count_passed(count)
        else:
            valid = isinstance(count,dict) and set(count) == {'url','httpStatus','mimeCategory','bodySha256','checkedAt',
                'total','countIncomplete','itemRows','countSummary','probes'} and count['url'] == japan_drive_scalar_count_url() \
                and type(count['httpStatus']) is int and count['httpStatus'] == 200 and count['mimeCategory'] == 'json' \
                and isinstance(count['bodySha256'],str) and bool(re.fullmatch(r'[a-f0-9]{64}',count['bodySha256'])) \
                and type(count['total']) is int and 48 < count['total'] <= 24000000 \
                and count['countIncomplete'] is False and type(count['itemRows']) is int and count['itemRows'] == 0 \
                and type(count['probes']) is int and count['probes'] == 1 and national_summary_matches(count['countSummary'],count)
        if not valid:
            return False
        observed = japan_drive_scalar_count_time(count['countSummary']['observedAt'])
        read_at = japan_drive_scalar_count_time(count['checkedAt'])
        now = japan_drive_scalar_count_time(checked_at)
        return observed <= read_at <= now < observed + 1800000
    except (KeyError,ValueError,TypeError,AttributeError,ReleaseError):
        return False


def japan_candidate_count(value, transport, lane, checked_at):
    # Explicit source failures and arbitrary extra fields are never pending.
    need(isinstance(value,dict) and set(value) == {'ok','total','countSummary','countIncomplete','items','requestedQueryHash'}
         and value['ok'] is True and value['items'] == [] and value['requestedQueryHash'] == japan_candidate_query_hash(lane),
         'japan_candidate_count_envelope')
    if value['total'] is None:
        need(value['countSummary'] is None and value['countIncomplete'] is True, 'japan_candidate_pending')
        return None
    count = {'url':japan_candidate_route(lane,'count'), **{key:transport[key] for key in ('httpStatus','mimeCategory','bodySha256')},
        'checkedAt':checked_at, 'total':value['total'], 'countIncomplete':value['countIncomplete'],
        'itemRows':0, 'countSummary':value['countSummary'], 'probes':1}
    if lane == 'combined':
        count['requestedQueryHash'] = value['requestedQueryHash']
    need(japan_candidate_fresh_count(count,lane,checked_at), 'japan_candidate_count')
    return count


def japan_candidate_current_counts(host, rows):
    """Recheck the native evidence epoch without restarting SSR/LIST/aggregate."""
    candidate_sha = host.japan_candidate_state['candidateSha256']
    for lane in ('combined','base'):
        need(canonical_sha(protected_identity(host.verify_candidate())) == candidate_sha, 'japan_candidate_changed')
        raw, transport = japan_candidate_http(host.port,japan_candidate_route(lane,'count'),'count')
        try:
            value = json.loads(raw)
        except (ValueError,UnicodeError):
            raise ReleaseError('china_host_japan_candidate_json') from None
        current = japan_candidate_count(value,transport,lane,japan_candidate_time())
        original = rows[lane]['count']
        need(current is not None and current['total'] == original['total']
             and current['countSummary'] == original['countSummary'], 'japan_candidate_current_count')
        need(canonical_sha(protected_identity(host.verify_candidate())) == candidate_sha, 'japan_candidate_changed')


def japan_candidate_receipts(value):
    rows = value.get('sourceReceipts')
    if not isinstance(rows,list):
        rows = [value['sourceReceipt']] if 'sourceReceipt' in value else []
    required = {'version','requestId','queryHash','table','kind','page','pageSize','startedAt','finishedAt','stage','supplierAttempted','outcome'}
    optional = {'reason','observedAt','httpFailure'}
    need(type(value.get('reads')) is int and 1 <= value['reads'] <= 8 and len(rows) == value['reads']
         and value.get('sourceReceiptsLimited',False) is False, 'japan_candidate_receipts')
    seen = set()
    for row in rows:
        need(isinstance(row,dict) and required <= set(row) <= required | optional
             and type(row['version']) is int and row['version'] == 1
             and isinstance(row['requestId'],str) and bool(re.fullmatch(r'[a-f0-9-]{36}',row['requestId']))
             and row['requestId'] not in seen and isinstance(row['queryHash'],str) and bool(re.fullmatch(r'[a-f0-9]{64}',row['queryHash']))
             and row['kind'] == 'list' and row['table'] == 'stats' and type(row['pageSize']) is int and row['pageSize'] == 48
             and type(row['page']) is int and 1 <= row['page'] <= 1000000 and row['outcome'] == 'fresh'
             and row['stage'] in ('query','access','storage','supplier','empty_verification','cooldown','queue')
             and type(row['supplierAttempted']) is bool and row.get('reason') != 'visitor_restricted', 'japan_candidate_receipt')
        for field in ('startedAt','finishedAt'):
            need(isinstance(row[field],str) and bool(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z',row[field])), 'japan_candidate_receipt_time')
        start = datetime.datetime.fromisoformat(row['startedAt'].replace('Z','+00:00'))
        finish = datetime.datetime.fromisoformat(row['finishedAt'].replace('Z','+00:00'))
        need(start <= finish, 'japan_candidate_receipt_time')
        seen.add(row['requestId'])


def japan_candidate_list(value, lane, count, checked_at):
    need(japan_candidate_fresh_count(count,lane,checked_at), 'japan_candidate_list_count')
    need(isinstance(value,dict) and value.get('ok') is True and type(value.get('page')) is int and value['page'] == 1
         and type(value.get('pageSize')) is int and value['pageSize'] == 24 and isinstance(value.get('items'),list)
         and 0 < len(value['items']) <= 24 and type(value.get('total')) is int and value['total'] == count['total']
         and national_summary_matches(value.get('countSummary'),count) and type(value.get('hasMore')) is bool
         and all(value.get(key) is False for key in ('partial','stale','interrupted'))
         and type(value.get('reads')) is int and value['reads'] >= 1
         and type(value.get('sourceScopeComplete')) is bool
         and all(value.get(key) != 'visitor_restricted' for key in ('reason','error')), 'japan_candidate_list')
    ids = []
    for row in value['items']:
        need(isinstance(row,dict) and isinstance(row.get('id'),str) and bool(re.fullmatch(r'ajes-[a-z0-9]+-[a-zA-Z0-9_-]+',row['id']))
             and row.get('market') == 'japan' and row.get('drive') == 'awd', 'japan_candidate_classification')
        ids.append(row['id'])
    need(len(set(ids)) == len(ids) and len(ids) <= count['total'], 'japan_candidate_list_membership')
    cursor = value.get('nextCursor')
    need(isinstance(cursor,str) and 0 < len(cursor) <= 2048 if value['hasMore'] else cursor is None, 'japan_candidate_cursor')
    page_count = last_cursor = None
    if lane == 'base':
        need(len(ids) == 24 and value['hasMore'] is True and value['sourceScopeComplete'] is True
             and value.get('scanLimited') is False, 'japan_candidate_base_complete')
        japan_candidate_receipts(value)
        nav = value.get('japanNavigation'); page_count = (count['total'] + 23) // 24
        need(isinstance(nav,dict) and type(nav.get('total')) is int and nav['total'] == count['total']
             and type(nav.get('pageCount')) is int and nav['pageCount'] == page_count and isinstance(nav.get('cursors'),dict)
             and nav['cursors'].get('2') == cursor, 'japan_candidate_navigation')
        last_cursor = nav['cursors'].get(str(page_count))
        need(isinstance(last_cursor,str) and bool(re.fullmatch(r'j5\.[1-9]\d{0,6}\.0\.[1-9]\d{0,6}\.[a-f0-9]{64}\.-\.[a-f0-9]{64}',last_cursor))
             and int(last_cursor.split('.')[3]) == page_count, 'japan_candidate_tail')
    return {'queryHash':japan_candidate_query_hash(lane), 'rows':len(ids), 'idsSha256':sha(json_bytes(ids)),
        'total':value['total'], 'countSummary':value['countSummary'], 'hasMore':value['hasMore'],
        'nextCursorSha256':sha(cursor.encode()) if cursor is not None else None,
        'pageCount':page_count, 'lastCursorSha256':sha(last_cursor.encode()) if last_cursor is not None else None,
        'classificationPassed':True, 'sourceScopeComplete':value['sourceScopeComplete'], 'reads':value['reads'], 'complete':True}


def japan_candidate_proof_fresh(value, plan, candidate_sha, checked_at):
    try:
        need(isinstance(value,dict) and set(value) == {'version','kind','policy','runtimeSha','controllerSha','imageId','nonceSha256',
            'candidateSha256','startedAt','checkedAt','elapsedMs','passed','base','combined','ingressSwitched','postSwitchAcceptanceRequired'}, 'japan_candidate_proof_shape')
        need(japan_candidate_policy(plan) and type(value['version']) is int and value['version'] == 1 and value['kind'] == 'japan-candidate-warmup-v1'
             and value['policy'] == JAPAN_CANDIDATE_WARMUP_POLICY and value['runtimeSha'] == plan['runtimeSha']
             and value['controllerSha'] == plan['controllerSha'] and value['imageId'] == plan['imageId']
             and value['nonceSha256'] == sha(plan['nonce'].encode()) and value['candidateSha256'] == candidate_sha
             and value['passed'] is True and value['ingressSwitched'] is False and value['postSwitchAcceptanceRequired'] is True
             and type(value['elapsedMs']) is int and 0 <= value['elapsedMs'] <= JAPAN_CANDIDATE_WARMUP_SECONDS * 1000, 'japan_candidate_proof_binding')
        start = japan_drive_scalar_count_time(value['startedAt']); end = japan_drive_scalar_count_time(value['checkedAt'])
        need(start <= end <= japan_drive_scalar_count_time(checked_at) and end-start <= JAPAN_CANDIDATE_WARMUP_SECONDS*1000+1000, 'japan_candidate_proof_time')
        for lane in ('combined','base'):
            row = value[lane]
            need(isinstance(row,dict) and set(row) == {'queryHash','ssr','count','list'} and row['queryHash'] == japan_candidate_query_hash(lane)
                 and japan_candidate_fresh_count(row['count'],lane,checked_at)
                 and start <= japan_drive_scalar_count_time(row['count']['checkedAt']) <= end
                 and row['list']['total'] == row['count']['total'] and national_summary_matches(row['list']['countSummary'],row['count']), 'japan_candidate_proof_count')
            ssr = row['ssr']; listed = row['list']
            digest = lambda item:isinstance(item,str) and bool(re.fullmatch(r'[a-f0-9]{64}',item))
            need(isinstance(ssr,dict) and set(ssr) == {'httpStatus','mimeCategory','bodySha256','bytes'}
                 and type(ssr['httpStatus']) is int and ssr['httpStatus'] == 200 and ssr['mimeCategory'] == 'html'
                 and digest(ssr['bodySha256']) and type(ssr['bytes']) is int and 0 < ssr['bytes'] <= JAPAN_CANDIDATE_MAX_BYTES,
                 'japan_candidate_proof_ssr')
            need(isinstance(listed,dict) and set(listed) == {'queryHash','rows','idsSha256','total','countSummary','hasMore',
                 'nextCursorSha256','pageCount','lastCursorSha256','classificationPassed','sourceScopeComplete','reads','complete'}
                 and listed['queryHash'] == japan_candidate_query_hash(lane) and type(listed['rows']) is int
                 and 0 < listed['rows'] <= 24 and listed['rows'] <= row['count']['total'] and digest(listed['idsSha256'])
                 and type(listed['hasMore']) is bool
                 and (digest(listed['nextCursorSha256']) if listed['hasMore'] else listed['nextCursorSha256'] is None)
                 and listed['classificationPassed'] is True and listed['complete'] is True
                 and type(listed['sourceScopeComplete']) is bool and type(listed['reads']) is int and listed['reads'] >= 1,
                 'japan_candidate_proof_list')
            if lane == 'base':
                need(listed['rows'] == 24 and listed['hasMore'] is True and listed['sourceScopeComplete'] is True
                     and listed['reads'] <= 8 and type(listed['pageCount']) is int
                     and listed['pageCount'] == (row['count']['total']+23)//24 and digest(listed['lastCursorSha256']),
                     'japan_candidate_proof_navigation')
            else:
                need(listed['pageCount'] is None and listed['lastCursorSha256'] is None, 'japan_candidate_proof_navigation')
        need(value['combined']['count']['total'] <= value['base']['count']['total'], 'japan_candidate_proof_totals')
        return True
    except (KeyError,ValueError,TypeError,AttributeError,ReleaseError):
        return False
