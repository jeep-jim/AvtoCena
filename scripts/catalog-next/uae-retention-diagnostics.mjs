import {safeUaeStorageDiagnostic,safeUaeImmutableDiagnostic} from './uae-immutable-write.mjs';

const CODE = /^uae_(?:state|retention|storage|gc|ssh|host|source|immutable)_[a-z0-9_]{1,120}$/;

// Only bounded, already classified metadata crosses the report boundary.
// Do not evaluate accessors or copy errors, causes, object keys or responses.
export function uaeRetentionFailure(error,fallback = 'uae_retention_operation_failed') {
  let message,diagnostic,immutable;
  try {
    message = Object.getOwnPropertyDescriptor(error,'message')?.value;
    diagnostic = safeUaeStorageDiagnostic(Object.getOwnPropertyDescriptor(error,'storageDiagnostic')?.value);
    immutable = safeUaeImmutableDiagnostic(Object.getOwnPropertyDescriptor(error,'immutableDiagnostic')?.value);
  } catch {}
  return {errorCode:typeof message === 'string' && CODE.test(message) ? message : fallback,
    ...(diagnostic ? {storageDiagnostic:diagnostic} : {}),...(immutable ? {immutableDiagnostic:immutable} : {})};
}
