# Closed output boundary; embedded into the separate fixed host template.
RUNTIME_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','reason','scopeStable',
                'observation','snapshot','schema','responseShape','providerDiagnostic','knownFailures','counters','sourceRowsExported','sourceCacheWrites',
                'applicationWrites','hostFileWrites','sharedPersistentUsage','sharedInstalledProcessCooldown',
                'sharedInstalledProcessQueue','productionCapabilityActivated'}
COUNTER_KEYS = {'chassisReads','chassisBytesRead','providerRequests','providerPostRequests','providerRequestBodyBytes','providerBytes','decodedBytes',
                'storageReads','storageWrites','usageReservationCalls','usageCasAttempts','usageCasConfirmed',
                'blockedIoAttempts','editorialReads','knownFailureReads','fxReads','seedConfigReads','indexReads',
                'indexBytesRead','blockedFilesystemAttempts','sourceCacheReads'}
OBSERVATION_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','status','reason','phase',
                    'compilerDiagnostic',
                    'query','exactTotal','sourceTotal','diagnosticAggregateWeight','groupRows','unknownGroups','unknownWeight','knownWeight','observedAt',
                    'sourceReceipt','sourceRowsExported','sourceCacheWrites','applicationWrites','productionCapabilityActivated'}
REASONS = {'chassis_missing','chassis_changed','already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','editorial_missing',
           'failure_metadata','known_refusal','index_unavailable','stored_currency_unavailable','evidence_changed','scope_refused',
           'filesystem_scope','index_changed','operation_failed','compiler_unavailable','compiler_input','compiler_constraint_fields',
           'compiler_editorial_specifications','schema_unavailable','binding','unsupported_filter',
           'ordinary_dictionary_observed','group_cap','response_bytes','aggregate_shape','aggregate_integer','aggregate_overflow','cohort_key','cohort_dimensions',
           'cohort_encoding','identity_or_finish','editorial_identity','group_key_prefix','rollup_missing','rollup_shape',
           'rollup_incomplete','currency','client_ip_missing','not_configured','quota_busy','quota_invalid','quota_exhausted',
           'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large',
           'empty_response','request_failed','source_disabled','provider_http'}
SHAPE_PHASES = {'decode':{'gzip_invalid','json_invalid'},'page_shape':{'root_not_array','row_limit_exceeded','row_not_object'},
                'aggregate_shape':{'total_invalid','count_row_count','make_name_missing'},
                'empty_confirmation':{'count_unavailable','count_unverified'},'http_status':{'non_success_status'}}


def report_integer(value, maximum=9007199254740991):
    return (type(value) is int or type(value) is float and value.is_integer()) and 0 <= value <= maximum


def report_exact(value, keys):
    return isinstance(value, dict) and set(value) == set(keys)


def report_hash(value):
    return isinstance(value, str) and SHA64.fullmatch(value) is not None


def report_time(value):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',value):
        return None
    try:
        return datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError:
        return None


def runtime_report(raw):
    try:
        return checked_runtime_report(raw)
    except (TypeError,KeyError,ValueError,OverflowError):
        raise ProbeRefused('node_output') from None


def checked_runtime_report(raw):
    need(isinstance(raw,bytes) and 0 < len(raw) <= 8192,'node_output')
    value=unique_json(raw)
    need(isinstance(value,dict),'node_output')
    if value.get('kind')=='japan-drive-group-count-fatal-v1':
        need(report_exact(value,{'version','kind','reason','providerRequests','usageWritesMayHaveOccurred'})
             and value['version']==1 and type(value['version']) is int
             and value['reason'] in {'process_failed','process_deadline','process_output'}
             and value['providerRequests'] is None and value['usageWritesMayHaveOccurred'] is True,'node_output')
        return value
    need(report_exact(value,RUNTIME_KEYS|({"dictionary"} if "dictionary" in value else set())) and value['version']==1 and type(value['version']) is int
         and value['kind']=='japan-drive-group-count-runtime-v1' and value['runtimeSha']==ACCEPTED_RUNTIME
         and all(type(value[key]) is bool for key in ['completed','passed','scopeStable'])
         and value['reason'] in REASONS|{None},'node_output')
    started,finished=(report_time(value[key]) for key in ['startedAt','finishedAt'])
    need(started is not None and finished is not None and 0 <= (finished-started).total_seconds() <= 1200,'node_output')
    need(all(report_integer(value[key]) and value[key]==0 for key in ['sourceRowsExported','sourceCacheWrites','applicationWrites','hostFileWrites'])
         and value['sharedPersistentUsage'] is True and value['sharedInstalledProcessCooldown'] is False
         and value['sharedInstalledProcessQueue'] is False and value['productionCapabilityActivated'] is False,'node_output')
    c=value['counters']
    need(report_exact(c,COUNTER_KEYS) and all(report_integer(c[key]) for key in COUNTER_KEYS-{'providerBytes','decodedBytes'})
         and c['providerRequests']<=(96 if 'dictionary' in value else 1) and c['providerPostRequests']==c['providerRequests']
         and c['providerRequestBodyBytes']<=262144
         and all(c[key] is None or report_integer(c[key],524288) for key in ['providerBytes','decodedBytes'])
         and c['storageReads']+c['storageWrites']<=1800 and c['usageReservationCalls']<=96
         and c['usageCasConfirmed']<=min(c['usageReservationCalls'],c['usageCasAttempts']) and c['usageCasAttempts']<=768
         and c['editorialReads']<=2 and c['knownFailureReads']<=2 and c['fxReads']<=1
         and c['seedConfigReads']<=8 and c['indexReads']<=3 and c['chassisReads']<=c['indexReads'] and c['indexBytesRead']+c['chassisBytesRead']<=3*134217728 and c['sourceCacheReads']<=2,'node_output')
    known=value['knownFailures']
    need(isinstance(known,list) and len(known)<=min(2,c['knownFailureReads']),'node_output')
    slots=set()
    for item in known:
        need(report_exact(item,{'slot','outcome','finishedAt','checkedAt','expiresAt','samePeer','applies','remainingMs'})
             and item['slot'] in {'table','count'} and item['slot'] not in slots
             and isinstance(item['outcome'],str) and (item['outcome'] in REASONS or re.fullmatch(r'http_[45]\d\d',item['outcome']))
             and all(type(item[key]) is bool for key in ['samePeer','applies'])
             and item['applies']==(item['samePeer'] or item['outcome']=='quota_exhausted')
             and report_integer(item['remainingMs'],300000),'node_output')
        slots.add(item['slot'])
        failure_at,checked_at,expires_at=(report_time(item[key]) for key in ['finishedAt','checkedAt','expiresAt'])
        duration=300000 if item['outcome']=='visitor_restricted' else 30000
        need(failure_at is not None and checked_at is not None and expires_at is not None
             and failure_at<=checked_at and started<=checked_at<=finished
             and expires_at==failure_at+datetime.timedelta(milliseconds=duration)
             and item['remainingMs']==max(0,round((expires_at-checked_at).total_seconds()*1000)),'node_output')
        if item['applies'] and item['remainingMs']>0:
            need(value['reason']=='known_refusal' and c['providerRequests']==0 and c['usageReservationCalls']==0,'node_output')
    if value['reason']=='known_refusal':
        need(any(item['applies'] and item['remainingMs']>0 for item in known),'node_output')
    s=value['snapshot']
    if s is not None:
        need(report_exact(s,{'indexDigest','bytes','rawSha256','editorialRevisionSha256','editorialSha256','epoch'})
             and all(report_hash(s[key]) for key in set(s)-{'bytes'}) and report_integer(s['bytes'],134217728) and s['bytes']>0,'node_output')
    schema=value['schema']
    if schema is not None:
        need(report_exact(schema,{'observations','fieldCount','fieldsSha256','bodyTypePresent','vehicleCategoryPresent','fuelPresent'})
             and report_integer(schema['observations'],2) and schema['observations']>0
             and report_integer(schema['fieldCount'],128) and schema['fieldCount']>=15 and report_hash(schema['fieldsSha256'])
             and all(type(schema[key]) is bool for key in ['bodyTypePresent','vehicleCategoryPresent','fuelPresent']),'node_output')
    shape=value['responseShape']
    if shape is not None:
        need(report_exact(shape,{'phase','code','rootKind','rowCount','wireBytes','decodedBytes'})
             and shape['phase'] in SHAPE_PHASES and shape['code'] in SHAPE_PHASES[shape['phase']]
             and shape['rootKind'] in {None,'array','object','string','number','boolean','null'}
             and all(shape[key] is None or report_integer(shape[key],524288) for key in ['rowCount','wireBytes','decodedBytes']),'node_output')
    diagnostic=value['providerDiagnostic']
    if diagnostic is not None:
        need(report_exact(diagnostic,{'wireSha256','httpStatus','classification','rootKind','rowCount','decodedBytes','decodedSha256','html','markers','objectError'})
             and report_hash(diagnostic['wireSha256']) and report_hash(diagnostic['decodedSha256'])
             and report_integer(diagnostic['httpStatus'],599) and diagnostic['httpStatus']>=100
             and diagnostic['classification'] in {'array','empty_array','object','scalar','non_json'}
             and diagnostic['rootKind'] in {None,'array','object','string','number','boolean','null'}
             and (diagnostic['rowCount'] is None or report_integer(diagnostic['rowCount'],524288))
             and report_integer(diagnostic['decodedBytes'],524288) and diagnostic['decodedBytes']==c['decodedBytes']
             and type(diagnostic['html']) is bool and c['providerRequests']>=1,'node_output')
        markers=diagnostic['markers']
        flags={'gzip','sqlSyntax','unknownColumn','unsupportedQuery','accessRefusal','credentialError','shortBotOrBan'}
        if markers is not None:
            need(report_exact(markers,{'inspectedBytes','truncated','stop'}|flags)
                 and report_integer(markers['inspectedBytes'],4096) and type(markers['truncated']) is bool
                 and markers['stop'] in {'complete','byte_limit','read_limit','time_limit','deadline','read_error','no_body'}
                 and markers['truncated']==(markers['stop'] not in {'complete','no_body'})
                 and all(type(markers[key]) is bool for key in flags),'node_output')
        obj=diagnostic['objectError']
        if obj is not None:
            need(report_exact(obj,{'knownKeys','category'}) and report_exact(obj['knownKeys'],{'error','message','code'})
                 and all(type(v) is bool for v in obj['knownKeys'].values())
                 and obj['category'] in {'unclassified','query_missing','sql_invalid','sql_or_access','auth','quota','visitor','method_unsupported','internal'}
                 and diagnostic['classification']=='object','node_output')
    o=value['observation']
    d=value.get('dictionary')
    if 'dictionary' in value:
        need(report_exact(d,{'weights','laneGroups','requestedQueryHash','baseTotal','knownPower','unknownPower','phase','lane','page','queryHash','encodedBytes','sourceTotal','exactTotal','pages','groups','coverageHash','error'})
          and o is None and value['scopeStable'] is True and s is not None and schema is not None
          and not any(schema[k] for k in ['bodyTypePresent','vehicleCategoryPresent','fuelPresent'])
          and d['phase'] in {'prepare','accepted','read','done'}
          and d['lane'] in {None,'facets','facetsWeight','total','invalid','width','invalid1','invalid6','invalid11','invalid16','invalid21','invalid26','invalid31','invalid36','invalid41','invalid46','invalid51','invalid56','invalid61','codes','chassis','markedWeight','chassisWeight','spellingWeight','spelling','textWeight','text','annualWeight','annual','editedWeight','edited'}
          and report_integer(d['page'],96) and report_integer(d['encodedBytes'],262144)
          and (d['queryHash'] is None or report_hash(d['queryHash']))
          and (d['sourceTotal'] is None or report_integer(d['sourceTotal']))
          and isinstance(d['weights'],dict) and set(d['weights']) <= {'facetsWeight','invalid','width','invalid1','invalid6','invalid11','invalid16','fallbackWeight','markedWeight','chassisWeight','chassisGrouped','spellingGrouped','textGrouped','annualGrouped','spellingWeight','textWeight','annualWeight','editedWeight'}
          and all(d['sourceTotal'] is not None and report_integer(w,d['sourceTotal']) for w in d['weights'].values())
          and all(not value['completed'] or k not in {'invalid','invalid1','invalid11'} or w==0 for k,w in d['weights'].items())
          and report_integer(d['pages'],96) and d['pages']<=c['providerRequests']<=d['pages']+1
          and d['requestedQueryHash']=='5364b6a4ff3515b22b12a5cc519295296d022c5508e0f33f2e395af56be1fd7a'
          and report_integer(d['groups'],24000) and d['pages']<=d['groups']<=250*d['pages']
          and type(d['laneGroups']) is dict and set(d['laneGroups']) <= {'total','invalid','width','invalid1','invalid11',
              'codes','chassis','markedWeight','chassisWeight','spellingWeight','spelling','textWeight','text',
              'facetsWeight','facets','annualWeight','annual','editedWeight','edited'}
          and all(report_integer(n,d['groups']) and n>0 for n in d['laneGroups'].values())
          and all(n==1 for lane,n in d['laneGroups'].items() if lane.endswith('Weight') or lane in {'total','width','invalid','invalid1','invalid11'})
          and sum(d['laneGroups'].values())==d['groups'] and sum((n+249)//250 for n in d['laneGroups'].values())<=d['pages']
          and c['providerRequests']<=c['usageCasConfirmed']<=c['usageReservationCalls']<=c['providerRequests']+1
          and (d['phase']=='done')==value['completed'],'node_output')
        if value['completed']:
            need(value['passed'] is True and value['reason'] is None and d['error'] is None
              and d['lane'] is not None and d['page']>=1 and report_hash(d['queryHash']) and report_hash(d['coverageHash'])
              and report_integer(d['sourceTotal']) and report_integer(d['baseTotal'],d['sourceTotal'])
              and all(report_integer(d[k],d['baseTotal']) for k in ['exactTotal','knownPower','unknownPower'])
              and d['knownPower']+d['unknownPower']==d['exactTotal']
              and (d['sourceTotal']==0 and d['pages']==1 and d['laneGroups']=={'total':1} or d['sourceTotal']>0
                   and {'total','invalid','width','invalid1','invalid11','codes','spellingWeight','textWeight','facetsWeight','annualWeight'}<=set(d['laneGroups'])
                   and 'facetsWeight' in d['weights'] and (d['weights']['facetsWeight']>0)==('facets' in d['laneGroups'])
                   and d['laneGroups'].get('facets',0)<=d['weights']['facetsWeight'])
              and d['pages']==c['providerRequests']==c['usageReservationCalls']==c['usageCasConfirmed']
              and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0
              and c['indexReads']==c['chassisReads']==3 and c['chassisBytesRead']>0 and c['indexBytesRead']==3*s['bytes']
              and c['providerRequestBodyBytes']==d['encodedBytes']>0 and c['editorialReads']==2
              and diagnostic is not None and diagnostic['httpStatus']==200 and diagnostic['classification']=='array'
              and shape is None and diagnostic['rowCount']>=1,'node_output')
        else:
            need(all(d[k] is None for k in ['exactTotal','baseTotal','knownPower','unknownPower','coverageHash'])
              and d['error'] in ['awd_deadline','awd_facet_missing','awd_facet_membership','awd_facet_unproven','awd_facet_weight','awd_facet_baseline',
               'ajes_drive_dictionary_null_pw','ajes_drive_dictionary_type_pw','ajes_drive_dictionary_long_pw','ajes_drive_dictionary_identity_pw',
               'ajes_drive_dictionary_chassis_key','ajes_drive_dictionary_facet_weight','ajes_drive_dictionary_annual_membership','local_busy','ajes_drive_dictionary_null_id', 'ajes_drive_dictionary_type_id', 'ajes_drive_dictionary_long_id', 'ajes_drive_dictionary_identity_id', 'ajes_drive_dictionary_null_marka_name', 'ajes_drive_dictionary_type_marka_name', 'ajes_drive_dictionary_long_marka_name', 'ajes_drive_dictionary_identity_marka_name', 'ajes_drive_dictionary_null_model_name', 'ajes_drive_dictionary_type_model_name', 'ajes_drive_dictionary_long_model_name', 'ajes_drive_dictionary_identity_model_name', 'ajes_drive_dictionary_null_grade', 'ajes_drive_dictionary_type_grade', 'ajes_drive_dictionary_long_grade', 'ajes_drive_dictionary_identity_grade', 'ajes_drive_dictionary_null_kuzov', 'ajes_drive_dictionary_type_kuzov', 'ajes_drive_dictionary_long_kuzov', 'ajes_drive_dictionary_identity_kuzov', 'ajes_drive_dictionary_null_priv', 'ajes_drive_dictionary_type_priv', 'ajes_drive_dictionary_long_priv', 'ajes_drive_dictionary_identity_priv', 'ajes_drive_dictionary_null_status', 'ajes_drive_dictionary_type_status', 'ajes_drive_dictionary_long_status', 'ajes_drive_dictionary_identity_status', 'ajes_drive_dictionary_null_kpp', 'ajes_drive_dictionary_type_kpp', 'ajes_drive_dictionary_long_kpp', 'ajes_drive_dictionary_identity_kpp', 'ajes_drive_dictionary_null_time', 'ajes_drive_dictionary_type_time', 'ajes_drive_dictionary_long_time', 'ajes_drive_dictionary_identity_time', 'ajes_drive_dictionary_aggregate', 'ajes_drive_dictionary_ajes_drive_dictionary_', 'ajes_drive_dictionary_ajes_japan_feed', 'ajes_drive_dictionary_annual', 'ajes_drive_dictionary_awd', 'ajes_drive_dictionary_binary_key_id', 'ajes_drive_dictionary_binary_key_marka_name', 'ajes_drive_dictionary_binary_key_model_name', 'ajes_drive_dictionary_binary_key_grade', 'ajes_drive_dictionary_binary_key_kuzov', 'ajes_drive_dictionary_binary_key_priv', 'ajes_drive_dictionary_binary_key_kpp', 'ajes_drive_dictionary_binary_key_time', 'ajes_drive_dictionary_binary_key_status', 'ajes_drive_dictionary_binary_key_pw', 'ajes_drive_dictionary_binary_key_color', 'ajes_drive_dictionary_cbr', 'ajes_drive_dictionary_chassis', 'ajes_drive_dictionary_code_literal', 'ajes_drive_dictionary_codes', 'ajes_drive_dictionary_count', 'ajes_drive_dictionary_coverage_order', 'ajes_drive_dictionary_drive', 'ajes_drive_dictionary_duplicate', 'ajes_drive_dictionary_edited', 'ajes_drive_dictionary_editor_identity', 'ajes_drive_dictionary_fwd', 'ajes_drive_dictionary_hex', 'ajes_drive_dictionary_id', 'ajes_drive_dictionary_identity', 'ajes_drive_dictionary_incomplete', 'ajes_drive_dictionary_invalid', 'ajes_drive_dictionary_japan', 'ajes_drive_dictionary_lane', 'ajes_drive_dictionary_length', 'ajes_drive_dictionary_make', 'ajes_drive_dictionary_marka_name', 'ajes_drive_dictionary_model', 'ajes_drive_dictionary_model_name', 'ajes_drive_dictionary_negative', 'ajes_drive_dictionary_neutral', 'ajes_drive_dictionary_noncanonical_ids', 'ajes_drive_dictionary_null', 'ajes_drive_dictionary_number', 'ajes_drive_dictionary_object', 'ajes_drive_dictionary_overflow', 'ajes_drive_dictionary_page', 'ajes_drive_dictionary_page_size', 'ajes_drive_dictionary_partition_coverage', 'ajes_drive_dictionary_positive', 'ajes_drive_dictionary_rwd', 'ajes_drive_dictionary_shape', 'ajes_drive_dictionary_sort', 'ajes_drive_dictionary_source_coverage', 'ajes_drive_dictionary_stats', 'ajes_drive_dictionary_string', 'ajes_drive_dictionary_table', 'ajes_drive_dictionary_text', 'ajes_drive_dictionary_total', 'ajes_drive_dictionary_transmission', 'ajes_drive_dictionary_two_wheel', 'ajes_drive_dictionary_up', 'ajes_drive_dictionary_weight', 'ajes_drive_dictionary_year', 'awd_age', 'awd_coverage', 'awd_limit', 'awd_query', 'awd_receipt', 'awd_rows', 'awd_size', 'connect_timeout', 'empty_response', 'invalid_response', 'not_configured', 'operation_failed', 'provider_http', 'query_too_large', 'quota_busy', 'quota_exhausted', 'quota_invalid', 'request_failed', 'request_timeout', 'response_too_large', 'source_disabled', 'unsupported', 'visitor_restricted']
              and value['reason']=='operation_failed','node_output')
    if DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED and d is None:
        need(value['completed'] is False and value['passed'] is False,'node_output')
        if value['reason']=='ordinary_dictionary_observed':
            need(o is not None and value['scopeStable'] is True and o.get('reason')==value['reason'],'node_output')
    if o is not None:
        need(report_exact(o,OBSERVATION_KEYS) and o['version']==1 and type(o['version']) is int
             and o['kind']=='japan-drive-group-count-observation-v1' and o['runtimeSha']==ACCEPTED_RUNTIME
             and all(type(o[key]) is bool for key in ['completed','passed']) and o['status'] in {'exact','refused'}
             and o['reason'] in REASONS|{None} and o['phase'] in {'prepare','native_read','cohort_validation','complete'}
             and all(report_integer(o[key]) and o[key]==0 for key in ['sourceRowsExported','sourceCacheWrites','applicationWrites'])
             and o['productionCapabilityActivated'] is False and value['scopeStable'] is True and s is not None and schema is not None,'node_output')
        os,of=(report_time(o[key]) for key in ['startedAt','finishedAt'])
        need(os is not None and of is not None and started<=os<=of<=finished,'node_output')
        need(all(o[key] is None or report_integer(o[key]) for key in ['exactTotal','sourceTotal','unknownWeight','knownWeight','diagnosticAggregateWeight'])
             and all(o[key] is None or report_integer(o[key],500) for key in ['groupRows','unknownGroups'])
             and (o['observedAt'] is None or report_time(o['observedAt']) is not None),'node_output')
        compiler=o['compilerDiagnostic']
        if compiler is not None:
            need(report_exact(compiler,{'version','code','guard','structure'}) and compiler['version']==1
                 and type(compiler['version']) is int and type(compiler['guard']) is int
                 and (compiler['code'],compiler['guard']) in {('ready',0),('input',1),('input',3),
                    ('constraint_fields',2),('editorial_specifications',4)},'node_output')
            structure=compiler['structure']
            counts={'modelBuckets','facts','astraYearZeroBuckets','astraYearZeroFacts','ignoredAstraFacts','otherFacts',
                    'legacyUnsupportedConstraintFacts','astraUnsupportedConstraintFacts','otherUnsupportedConstraintFacts',
                    'editorialEntries','japanEditorialEntries','visibleJapanEditorialEntries',
                    'legacyUnsupportedEditorialEntries','forcedNativeEditorialEntries','unsupportedEditorialEntries',
                    'invalidDriveEntries','invalidBodyEntries'}
            need(report_exact(structure,counts|{'indexPresent','constraints','specifications'})
                 and type(structure['indexPresent']) is bool and all(report_integer(structure[k]) for k in counts),'node_output')
            fields={'fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission',
                    'drive','bodyType','engineCode','grossVehicleWeightKg','generation','chassisCode',
                    'motorPeakKw','batteryKwh','astraIdentity','other'}
            specs={'drive','bodyType','transmission','color','powerHp','powerDataSource','powerDataConfidence','other'}
            need(report_exact(structure['constraints'],fields) and report_exact(structure['specifications'],specs)
                 and all(report_integer(v) for v in structure['constraints'].values())
                 and all(report_integer(v) for v in structure['specifications'].values()),'node_output')
            need(structure['astraYearZeroFacts']+structure['otherFacts']==structure['facts']
                 and structure['ignoredAstraFacts']<=structure['astraYearZeroFacts']
                 and structure['astraYearZeroBuckets']<=structure['modelBuckets']
                 and structure['legacyUnsupportedConstraintFacts']==structure['astraUnsupportedConstraintFacts']+structure['otherUnsupportedConstraintFacts']
                 and structure['astraUnsupportedConstraintFacts']<=structure['ignoredAstraFacts']
                 and structure['otherUnsupportedConstraintFacts']<=structure['facts']-structure['ignoredAstraFacts']
                 and structure['legacyUnsupportedConstraintFacts']<=structure['facts']
                 and structure['visibleJapanEditorialEntries']<=structure['japanEditorialEntries']<=structure['editorialEntries']
                 and all(structure[k]<=structure['visibleJapanEditorialEntries'] for k in ['legacyUnsupportedEditorialEntries',
                    'forcedNativeEditorialEntries','unsupportedEditorialEntries','invalidDriveEntries','invalidBodyEntries']),'node_output')
            if compiler['code']=='ready':
                need(structure['indexPresent'] and structure['otherUnsupportedConstraintFacts']==0
                     and structure['unsupportedEditorialEntries']==0,'node_output')
            elif compiler['code']=='constraint_fields':
                need(structure['otherUnsupportedConstraintFacts']>0 and o['reason']=='compiler_constraint_fields','node_output')
            elif compiler['code']=='editorial_specifications':
                need(structure['unsupportedEditorialEntries']>0 and o['reason']=='compiler_editorial_specifications','node_output')
            else:
                need(o['reason']=='compiler_input','node_output')
        if o['reason'] in {'compiler_input','compiler_constraint_fields','compiler_editorial_specifications'}:
            need(compiler is not None and o['query'] is None and c['providerRequests']==0,'node_output')
        q=o['query']
        if q is not None:
            need(report_exact(q,{'sha256','bytes','encodedBytes'}) and report_hash(q['sha256'])
                 and report_integer(q['bytes'],8*1024*1024) and 0<q['bytes']<=q['encodedBytes']
                 and report_integer(q['encodedBytes'],8*1024*1024)
                 and compiler is not None and compiler['code']=='ready','node_output')
        r=o['sourceReceipt']
        if r is not None:
            need(report_exact(r,{'sha256','queryHash','table','kind','page','pageSize','stage','outcome','supplierAttempted','reason','observedAt'})
                 and report_hash(r['sha256']) and report_hash(r['queryHash']) and r['table']=='stats' and r['kind']=='count'
                 and r['page']==1 and type(r['page']) is int and r['pageSize']==500 and type(r['pageSize']) is int
                 and r['stage'] in {'query','access','storage','supplier','empty_verification','cooldown','queue'}
                 and r['outcome'] in {'fresh','stale','partial','unavailable'} and type(r['supplierAttempted']) is bool
                 and (r['reason'] in REASONS|{None} or isinstance(r['reason'],str) and re.fullmatch(r'http_[45]\d\d',r['reason']))
                 and (r['observedAt'] is None or report_time(r['observedAt']) is not None)
                 and q is not None and r['queryHash']==q['sha256'],'node_output')
        if DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED:
            need(o['completed'] is False and o['passed'] is False
                 and o['exactTotal'] is None and o['sourceTotal'] is None,'node_output')
            if o['diagnosticAggregateWeight'] is None:
                need(all(o[k] is None for k in ['knownWeight','unknownWeight','unknownGroups']),'node_output')
            else:
                need(all(report_integer(o[k]) for k in ['knownWeight','unknownWeight','unknownGroups','groupRows'])
                     and o['knownWeight']+o['unknownWeight']==o['diagnosticAggregateWeight']
                     and o['unknownGroups']<=o['groupRows'] and o['unknownWeight']>=o['unknownGroups']
                     and (o['unknownGroups']==0)==(o['unknownWeight']==0)
                     and (o['groupRows']==o['unknownGroups'])==(o['knownWeight']==0),'node_output')
        if o['diagnosticAggregateWeight'] is not None or o['reason']=='ordinary_dictionary_observed':
            need(DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED and o['completed'] is False and o['passed'] is False
                 and o['status']=='refused' and o['reason']==value['reason']=='ordinary_dictionary_observed' and o['phase']=='cohort_validation'
                 and o['groupRows'] is not None and 1<=o['groupRows']<=500
                 and o['diagnosticAggregateWeight'] is not None and o['diagnosticAggregateWeight']>=o['groupRows']
                 and q is not None and c['providerRequestBodyBytes']==q['encodedBytes']
                 and r is not None and r['stage']=='supplier'
                 and r is not None and r['outcome']=='fresh' and r['supplierAttempted'] is True
                 and r['observedAt']==o['observedAt'] and o['observedAt'] is not None
                 and c['providerRequests']==c['usageReservationCalls']==c['usageCasConfirmed']==1
                 and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0,'node_output')
        if o['completed']:
            need(o['passed'] is True and o['status']=='exact' and o['reason'] is None and o['phase']=='complete'
                 and all(o[key] is not None for key in ['exactTotal','sourceTotal','groupRows','unknownGroups','unknownWeight','knownWeight','observedAt'])
                 and o['exactTotal']<=o['sourceTotal'] and o['knownWeight']+o['unknownWeight']==o['sourceTotal']
                 and o['unknownGroups']<o['groupRows'] and r is not None and r['outcome']=='fresh'
                 and r['supplierAttempted'] is True and r['observedAt']==o['observedAt'] and c['providerRequests']==1,'node_output')
        else:
            need(o['passed'] is False and o['status']=='refused' and o['reason'] in REASONS and o['exactTotal'] is None,'node_output')
    if value['completed'] and d is None:
        need(value['passed'] is True and value['scopeStable'] is True and o is not None and o['completed'] is True
             and c['providerRequests']==1 and c['usageReservationCalls']==1 and c['usageCasConfirmed']==1
             and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0,'node_output')
    elif not value['completed']:
        need(value['passed'] is False and value['reason'] in REASONS,'node_output')
    return value
