# Closed saved-failure output projection. Used unchanged by host and runner.
RUNTIME_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','reason','records','counters',
                'sourceRowsExported','rawSqlExported','peerExported','credentialValuesExported',
                'failureMetadataMutation','ttlPolicyMutation','productionCapabilityActivated'}
COUNTER_KEYS = {'storageReads','wireBytes','acceptedBytes','blockedIoAttempts','providerRequests','quotaReservations',
                'storageWrites','objectListings','filesystemReads','filesystemWrites','blockedFilesystemAttempts'}
RECORD_KEYS = {'slot','checkedAt','readError','readStatus','readBytes','recordSha256','present','schemaValid','kind','page',
               'pageSize','outcome','startedAt','finishedAt','httpStatus','providerCode','sqlBytes','sqlSha256',
               'ageMs','ttlMs','expiresAt','active'}
REASONS = {'already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','scope_refused',
           'object_read_failed','filesystem_scope'}
READ_ERRORS = {'scope_refused','storage_status','response_too_large','response_encoding','response_size',
               'storage_timeout','storage_transport','record_invalid'}
OUTCOMES = {'visitor_restricted','client_ip_missing','not_configured','request_failed','request_timeout','connect_timeout',
            'invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large',
            'quota_exhausted','quota_busy','local_busy','source_disabled','market_not_supported','operation_failed','other'}
KINDS = {'list','detail','count','models','makes','colors','census','chassis'}


def report_integer(value, maximum=9007199254740991, minimum=0):
    return type(value) is int and minimum <= value <= maximum


def report_exact(value, keys):
    return isinstance(value, dict) and set(value) == keys


def report_hash(value):
    return isinstance(value, str) and SHA64.fullmatch(value) is not None


def report_time(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', value):
        return None
    try:
        parsed = datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
        delta = parsed - datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)
        return (delta.days * 86400 + delta.seconds) * 1000 + delta.microseconds // 1000
    except (ValueError, OverflowError):
        return None


def runtime_report(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= 8192, 'node_output')
    value = unique_json(raw)
    if isinstance(value, dict) and value.get('kind') == 'japan-saved-failure-fatal-v1':
        need(report_exact(value, {'version','kind','reason','providerRequests','usageWritesMayHaveOccurred'})
             and type(value['version']) is int and value['version'] == 1
             and value['reason'] in {'process_failed','process_deadline','process_output'}
             and type(value['providerRequests']) is int and value['providerRequests'] == 0
             and value['usageWritesMayHaveOccurred'] is False, 'node_output')
        return value
    need(report_exact(value, RUNTIME_KEYS) and type(value['version']) is int and value['version'] == 1
         and value['kind'] == 'japan-saved-failure-runtime-v1' and value['runtimeSha'] == ACCEPTED_RUNTIME, 'node_output')
    started, finished = report_time(value['startedAt']), report_time(value['finishedAt'])
    need(started is not None and finished is not None and finished >= started
         and type(value['completed']) is bool and value['passed'] is value['completed']
         and (value['reason'] is None if value['completed'] else value['reason'] in REASONS), 'node_output')
    for key in ('sourceRowsExported','credentialValuesExported'):
        need(type(value[key]) is int and value[key] == 0, 'node_output')
    for key in ('rawSqlExported','peerExported','failureMetadataMutation','ttlPolicyMutation','productionCapabilityActivated'):
        need(value[key] is False, 'node_output')
    counters = value['counters']
    need(report_exact(counters, COUNTER_KEYS) and all(report_integer(n) for n in counters.values())
         and counters['storageReads'] <= 2 and counters['acceptedBytes'] <= 131072
         and counters['acceptedBytes'] <= counters['wireBytes'], 'node_output')
    need(all(counters[key] == 0 for key in ('providerRequests','quotaReservations','storageWrites','objectListings',
                                            'filesystemReads','filesystemWrites')), 'node_output')
    records = value['records']
    need(isinstance(records, list) and len(records) <= 2, 'node_output')
    for index, row in enumerate(records):
        need(report_exact(row, RECORD_KEYS) and row['slot'] == ('latest_stats','stats_count')[index], 'node_output')
        checked = report_time(row['checkedAt'])
        need(checked is not None and started <= checked <= finished and type(row['schemaValid']) is bool
             and (row['readError'] is None or row['readError'] in READ_ERRORS)
             and (row['readStatus'] is None or report_integer(row['readStatus'],599,100))
             and report_integer(row['readBytes']) and (row['recordSha256'] is None or report_hash(row['recordSha256']))
             and (row['present'] is None or type(row['present']) is bool), 'node_output')
        for key, maximum in (('page',1000000),('pageSize',500)):
            need(row[key] is None or report_integer(row[key],maximum,1), 'node_output')
        need(row['kind'] is None or row['kind'] in KINDS, 'node_output')
        need(row['outcome'] is None or isinstance(row['outcome'], str)
             and (row['outcome'] in OUTCOMES or re.fullmatch(r'http_[1-5]\d\d',row['outcome'])), 'node_output')
        need(row['httpStatus'] is None or report_integer(row['httpStatus'],599,100), 'node_output')
        need(row['providerCode'] is None or isinstance(row['providerCode'],str)
             and re.fullmatch(r'(bot|ban)\d{0,12}',row['providerCode']), 'node_output')
        need(row['sqlBytes'] is None or report_integer(row['sqlBytes'],65536), 'node_output')
        need(row['sqlSha256'] is None or report_hash(row['sqlSha256']), 'node_output')
        need((row['sqlBytes'] is None) == (row['sqlSha256'] is None), 'node_output')
        for key in ('startedAt','finishedAt','expiresAt'):
            need(row[key] is None or report_time(row[key]) is not None, 'node_output')
        if row['ageMs'] is not None:
            need(report_integer(row['ageMs'],minimum=-9007199254740991) and row['finishedAt'] is not None
                 and row['ttlMs'] == (300000 if row['outcome']=='visitor_restricted' else 30000)
                 and row['expiresAt'] is not None and row['ageMs'] == checked-report_time(row['finishedAt'])
                 and report_time(row['expiresAt']) == report_time(row['finishedAt'])+row['ttlMs']
                 and (row['active'] is None if row['ageMs'] < 0 else type(row['active']) is bool
                      and row['active'] == (row['ageMs'] < row['ttlMs'])), 'node_output')
        else:
            need(row['ttlMs'] is None and row['expiresAt'] is None and row['active'] is None, 'node_output')
        if row['present'] is True:
            need(row['readError'] is None and row['readStatus']==200 and row['readBytes']<=65536
                 and report_hash(row['recordSha256']), 'node_output')
        elif row['present'] is False:
            need(row['readError'] is None and row['readStatus']==404 and row['readBytes']<=65536
                 and row['recordSha256'] is None, 'node_output')
        else:
            need(row['readError'] in READ_ERRORS, 'node_output')
        if row['present'] is not True:
            need(row['schemaValid'] is False and all(row[key] is None for key in
                 ('kind','page','pageSize','outcome','startedAt','finishedAt','httpStatus','providerCode','sqlBytes','sqlSha256',
                  'ageMs','ttlMs','expiresAt','active')), 'node_output')
        if row['schemaValid']:
            need(row['present'] is True and row['kind'] in KINDS and (row['slot']!='stats_count' or row['kind']=='count')
                 and row['page'] is not None and row['pageSize'] is not None and row['startedAt'] is not None
                 and row['finishedAt'] is not None and report_time(row['finishedAt']) >= report_time(row['startedAt'])
                 and row['outcome'] is not None and row['sqlSha256'] is not None, 'node_output')
    need(sum(row['readBytes'] for row in records) <= counters['wireBytes'], 'node_output')
    if value['completed']:
        need(len(records)==2 and counters['storageReads']==2 and all(row['readError'] is None for row in records)
             and counters['blockedIoAttempts']==0 and counters['blockedFilesystemAttempts']==0, 'node_output')
    if value['reason']=='profile_pending':
        need(not records and all(n==0 for n in counters.values()), 'node_output')
    return value
