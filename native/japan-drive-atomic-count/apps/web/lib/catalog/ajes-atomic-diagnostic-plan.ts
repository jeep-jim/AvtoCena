import 'server-only';
import type {ajesQuery} from './ajes-query';
export type AjesAtomicDiagnosticBinding=Readonly<{requestedQueryHash:string;sourceQueryHash:string;queryHash:string;
 countQueryHash:string;predicateHash:string;constantsSha256:string;evidenceEpoch:string;schemaHash:string;
 runtimeSha:string;indexDigest:string;editorialRevisionSha256:string;sourceReviewSha256:string;witnessQueryHash:string}>;
export type AjesAtomicDiagnosticPlan=Readonly<{kind:'japan-atomic-diagnostic-plan-v1';diagnosticOnly:true;
 binding:AjesAtomicDiagnosticBinding;queryBytes:number;encodedSqlParameterBytes:number}>;
type Query=ReturnType<typeof ajesQuery>&{atomicCount:{constantsSha256:string};atomicDiagnostic:true};
const plans=new WeakMap<object,{query:Query;consumed:boolean}>();
export function isConsumedAjesAtomicDiagnosticPlan(plan:unknown):plan is AjesAtomicDiagnosticPlan{
 return Boolean(plan&&typeof plan==='object'&&plans.get(plan)?.consumed===true);
}
export function bindAjesAtomicDiagnosticPlan(metadata:AjesAtomicDiagnosticPlan,query:Query):AjesAtomicDiagnosticPlan{
 const plan=Object.freeze({...metadata,binding:Object.freeze({...metadata.binding})});
 plans.set(plan,{query:Object.freeze({...query,atomicCount:Object.freeze({...query.atomicCount})}),consumed:false});return plan;
}
/** A JSON copy cannot execute; a second use cannot retry with another peer or
 * after a refusal. The runtime adapter additionally enforces its one-read IO. */
export function consumeAjesAtomicDiagnosticQuery(plan:AjesAtomicDiagnosticPlan):Query{
 const entry=plans.get(plan);if(!entry||entry.consumed)throw Error('ajes_atomic_diagnostic_untrusted_or_consumed');
 entry.consumed=true;return entry.query;
}
