/** Internal permission for one fixed combined diagnostic, not live capability. */
export const ATOMIC_DIAGNOSTIC_RUNTIME='5750359b0f5b04584f96d239fce4158cd2a4a863';
export const ATOMIC_DIAGNOSTIC_INDEX=Object.freeze({digest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
 rawSha256:'66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c',bytes:122298260});
export type AtomicDiagnosticPolicy={executionEnabled:boolean;sourceReviewSha256:string|null;
 priorConstantReceiptSha256:'999aaa005e4a1b8c3b8330932de30f8ff8ed87c29e490564aff9e778072f3c8d';
 priorCapabilityEstablished:false;maxEncodedSqlParameterBytes:32768};
/** Run1 did not establish SQL capability. The next operation is a separately
 * reviewed composite diagnostic. Production active capability stays null. */
export const ATOMIC_DIAGNOSTIC_POLICY:AtomicDiagnosticPolicy=Object.freeze({executionEnabled:true,sourceReviewSha256:'5c8f5765e29563077c0dfbca3fc932916c6e2d992ea49bc326bf892182494c0e',
 priorConstantReceiptSha256:'999aaa005e4a1b8c3b8330932de30f8ff8ed87c29e490564aff9e778072f3c8d',
 priorCapabilityEstablished:false,maxEncodedSqlParameterBytes:32768});
export function atomicDiagnosticPermission(policy:AtomicDiagnosticPolicy):boolean{
 return Boolean(policy&&typeof policy==='object'&&!Array.isArray(policy)
  &&Object.keys(policy).length===5&&['executionEnabled','sourceReviewSha256','priorConstantReceiptSha256','priorCapabilityEstablished',
   'maxEncodedSqlParameterBytes'].every(key=>Object.hasOwn(policy,key))
  &&policy.executionEnabled===true&&typeof policy.sourceReviewSha256==='string'&&/^[a-f0-9]{64}$/.test(policy.sourceReviewSha256)
  &&policy.priorConstantReceiptSha256==='999aaa005e4a1b8c3b8330932de30f8ff8ed87c29e490564aff9e778072f3c8d'
  &&policy.priorCapabilityEstablished===false&&policy.maxEncodedSqlParameterBytes===32768);
}
