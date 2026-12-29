const STARTUP_ISSUES = new Set(['access_denied','host_identity','invalid_key','connect_timeout','connect_refused',
  'network_unreachable','peer_closed','unknown']);

export function classifySshStartupIssue(part) {
  const message=String(part);
  if (/permission denied/i.test(message)) return 'access_denied';
  if (/host key|identification has changed/i.test(message)) return 'host_identity';
  if (/bad permissions|invalid format/i.test(message)) return 'invalid_key';
  if (/connection timed out|operation timed out/i.test(message)) return 'connect_timeout';
  if (/connection refused/i.test(message)) return 'connect_refused';
  if (/network is unreachable|no route to host/i.test(message)) return 'network_unreachable';
  if (/connection closed|connection reset/i.test(message)) return 'peer_closed';
  return null;
}

export function safeSshStartupDiagnostic(value) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3
      || !Number.isInteger(value.attempts) || value.attempts < 1 || value.attempts > 3
      || !STARTUP_ISSUES.has(value.issue)
      || !(value.exitCode === null || Number.isInteger(value.exitCode) && value.exitCode >= 0 && value.exitCode <= 255)) return undefined;
  return {attempts:value.attempts,issue:value.issue,exitCode:value.exitCode};
}
