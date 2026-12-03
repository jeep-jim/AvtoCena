"""Validate bounded failure-only telemetry; never upgrade functional outcome."""
import copy

PREDICATES = (
    'queryMatches', 'sameDocument', 'formVisible', 'notBusy', 'marketMatches',
    'makeMatches', 'modelMatches', 'cityMatches', 'headingMatches', 'cardsPresent',
    'loadedCountMatches', 'cardLinksPresent', 'cardTitlesMatch', 'notRetained',
    'notUnavailable', 'panelStateMatches', 'realRscSeen', 'networkFailureClear',
    'pageErrorsClear', 'countsWithinBounds')
COUNTS = ('cards', 'loadedCount', 'mobilePanelCount', 'titlesUnique', 'titlesMissing',
          'titlesDuplicate', 'titlesEmpty', 'titlesMatching')
AVAILABLE_KEYS = {'version', 'available', 'selectionStage', 'predicates', 'counts', 'failedPredicates'}
UNAVAILABLE_KEYS = {'version', 'available', 'selectionStage', 'reason'}


def require(ok, code):
    if not ok:
        raise ValueError(code)


def checked_snapshot(value, stage):
    require(isinstance(value, dict) and type(value.get('version')) is int and value['version'] == 1
        and type(value.get('available')) is bool, 'failure_snapshot_identity')
    require(type(stage) is int and stage in (0, 1, 2) and type(value.get('selectionStage')) is int
        and value['selectionStage'] == stage, 'failure_snapshot_stage')
    if not value['available']:
        require(set(value) == UNAVAILABLE_KEYS and value.get('reason') in ('timeout', 'unavailable'),
            'failure_snapshot_unavailable_shape')
        return copy.deepcopy(value)
    require(set(value) == AVAILABLE_KEYS, 'failure_snapshot_exact_keys')
    predicates, counts = value.get('predicates'), value.get('counts')
    require(isinstance(predicates, dict) and set(predicates) == set(PREDICATES), 'failure_predicate_keys')
    require(all(type(predicates[k]) is bool or k == 'sameDocument' and predicates[k] is None
                for k in PREDICATES), 'failure_predicate_value')
    require(isinstance(counts, dict) and set(counts) == set(COUNTS), 'failure_count_keys')
    require(all(v is None or type(v) is int and 0 <= v <= 1_000_000 for v in counts.values()),
        'failure_count_bounds')
    require(type(value.get('failedPredicates')) is list and
        value['failedPredicates'] == [k for k in PREDICATES if predicates[k] is False],
        'failure_false_predicate_list')
    require(predicates['countsWithinBounds'] is all(v is not None for v in counts.values()),
        'failure_count_completeness')
    if counts['cards'] is not None:
        cards = counts['cards']
        require(predicates['cardsPresent'] is (cards > 0), 'failure_cards_present_claim')
        if counts['loadedCount'] is not None:
            require(predicates['loadedCountMatches'] is (cards > 0 and cards == counts['loadedCount']),
                'failure_loaded_count_claim')
        partitions = [counts[k] for k in ('titlesUnique', 'titlesMissing', 'titlesDuplicate')]
        if all(v is not None for v in partitions):
            require(sum(partitions) == cards, 'failure_title_partition')
        if counts['titlesMatching'] is not None:
            require(predicates['cardTitlesMatch'] is (cards > 0 and counts['titlesMatching'] == cards),
                'failure_title_match_claim')
    if counts['titlesUnique'] is not None and counts['titlesEmpty'] is not None:
        require(counts['titlesEmpty'] <= counts['titlesUnique'], 'failure_empty_title_count')
        if counts['titlesMatching'] is not None:
            require(counts['titlesMatching'] <= counts['titlesUnique'] - counts['titlesEmpty'],
                'failure_matching_title_count')
    return copy.deepcopy(value)


def audit_failure_snapshots(report):
    result = []
    for entry in report['cases']:
        if entry['passed']:
            require('failureSnapshot' not in entry, 'failure_snapshot_on_success_case')
            continue
        require('failureSnapshot' in entry, 'failure_snapshot_missing')
        snapshot = checked_snapshot(entry['failureSnapshot'], entry['network'].get('maxStage'))
        result.append({'width': entry['width'], 'snapshot': snapshot,
            'scope': 'Selection-readiness telemetry at capture time. False predicates are not automatically causes of later close/Back failures.',
            'functionalOutcomeChanged': False})
    return result
