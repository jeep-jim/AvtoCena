import 'server-only';
import type {ajesQuery,AjesQuery} from './ajes-query';
import type {AjesAtomicCountBinding} from './ajes-atomic-count-proof';

export type AjesAtomicCountPlan=Readonly<{binding:AjesAtomicCountBinding;queryBytes:number;encodedSqlParameterBytes:number}>;
type Query=ReturnType<typeof ajesQuery>&{atomicCount:{constantsSha256:string}};
type ListQuery=ReturnType<typeof ajesQuery>&{atomicListCount:ReturnType<typeof ajesQuery>};
const plans=new WeakMap<object,{count:Query;list:(input:AjesQuery)=>ListQuery}>();

/** Called only by the native snapshot compiler after its domain, capability,
 * schema, ordinary policy and bounded-size checks. The token is not JSON. */
export function bindAjesAtomicCountPlan(metadata:AjesAtomicCountPlan,query:Query,list:(input:AjesQuery)=>ListQuery):AjesAtomicCountPlan{
 const plan=Object.freeze({...metadata});
 plans.set(plan,{count:Object.freeze({...query,atomicCount:Object.freeze({...query.atomicCount})}),list});return plan;
}
export function ajesAtomicCompiledQuery(plan:AjesAtomicCountPlan):Query{
 const value=plans.get(plan);if(!value)throw Error('ajes_atomic_plan_untrusted');return value.count;
}
export function ajesAtomicCompiledListQuery(plan:AjesAtomicCountPlan,input:AjesQuery):ListQuery{
 const value=plans.get(plan);if(!value)throw Error('ajes_atomic_plan_untrusted');return value.list(input);
}
