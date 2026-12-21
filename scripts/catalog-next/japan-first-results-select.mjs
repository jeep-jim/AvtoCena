import * as recovery from './catalog-recovery-scope.mjs';
import * as acceptedRecovery from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import * as lifecycle from './japan-lifecycle-scope.mjs';
export const japanLifecycleFor = sha => sha === recovery.JAPAN_NATIONAL_RUNTIME ? recovery
 : sha === acceptedRecovery.JAPAN_NATIONAL_RUNTIME ? acceptedRecovery
 : sha === firstResults.JAPAN_NATIONAL_RUNTIME ? firstResults : lifecycle;
