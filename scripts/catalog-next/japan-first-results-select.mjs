import * as recovery from './catalog-recovery-scope.mjs';
import * as acceptedRecovery from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import * as lifecycle from './japan-lifecycle-scope.mjs';
import * as encyclopedia from './encyclopedia-domain-code-scope.mjs';
import * as names from './market-names-code-scope.mjs';
export const japanLifecycleFor = sha => sha === names.JAPAN_NATIONAL_RUNTIME ? names
 : sha === encyclopedia.JAPAN_NATIONAL_RUNTIME ? encyclopedia
 : sha === recovery.JAPAN_NATIONAL_RUNTIME ? recovery
 : sha === acceptedRecovery.JAPAN_NATIONAL_RUNTIME ? acceptedRecovery
 : sha === firstResults.JAPAN_NATIONAL_RUNTIME ? firstResults : lifecycle;
