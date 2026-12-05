import {safeParserStorageDiagnostic,safeParserImmutableDiagnostic} from './parser-market-immutable-write.mjs';

const CODE = /^parser_(?:state|retention|storage|gc|ssh|host|source|immutable)_[a-z0-9_]{1,120}$/;

// Only bounded, already classified metadata crosses the report boundary.
// Do not evaluate accessors or copy errors, causes, object keys or responses.
export function parserRetentionFailure(error,fallback = 'parser_retention_operation_failed') {
  let message,diagnostic,immutable;
  try {
    message = Object.getOwnPropertyDescriptor(error,'message')?.value;
    diagnostic = safeParserStorageDiagnostic(Object.getOwnPropertyDescriptor(error,'storageDiagnostic')?.value);
    immutable = safeParserImmutableDiagnostic(Object.getOwnPropertyDescriptor(error,'immutableDiagnostic')?.value);
  } catch {}
  return {errorCode:typeof message === 'string' && CODE.test(message) ? message : fallback,
    ...(diagnostic ? {storageDiagnostic:diagnostic} : {}),...(immutable ? {immutableDiagnostic:immutable} : {})};
}
