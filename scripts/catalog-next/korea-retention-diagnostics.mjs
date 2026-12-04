import {safeKoreaStorageDiagnostic} from './korea-immutable-write.mjs';

const CODE = /^korea_(?:state|retention|storage|gc|ssh|host|source|failed_source_gc|abandoned_generation_gc)_[a-z0-9_]{1,120}$/;

// Only bounded, already classified metadata crosses the report boundary.
// Do not evaluate accessors or copy errors, causes, object keys or responses.
export function koreaRetentionFailure(error,fallback = 'korea_retention_operation_failed') {
  let message,diagnostic;
  try {
    message = Object.getOwnPropertyDescriptor(error,'message')?.value;
    diagnostic = safeKoreaStorageDiagnostic(Object.getOwnPropertyDescriptor(error,'storageDiagnostic')?.value);
  } catch {}
  return {errorCode:typeof message === 'string' && CODE.test(message) ? message : fallback,
    ...(diagnostic ? {storageDiagnostic:diagnostic} : {})};
}
