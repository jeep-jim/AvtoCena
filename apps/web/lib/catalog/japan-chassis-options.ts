import {validAjesChassisCode} from './ajes-chassis-protocol';

export type JapanChassisOptions={version:1;codes:string[];observedAt:string;stale:boolean;complete:boolean};
export function checkedJapanChassisOptions(value:unknown):JapanChassisOptions|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as JapanChassisOptions;
 if(row.version!==1||!Array.isArray(row.codes)||row.codes.length>5000
  ||row.codes.some(code=>!code||!validAjesChassisCode(code))||new Set(row.codes).size!==row.codes.length
  ||typeof row.observedAt!=='string'||!Number.isFinite(Date.parse(row.observedAt))
  ||typeof row.stale!=='boolean'||typeof row.complete!=='boolean'||row.stale&&row.complete)return null;
 return {version:1,codes:row.codes,observedAt:row.observedAt,stale:row.stale,complete:row.complete};
}

export function japanChassisOptionsQuery(make:string,model:string):string|null {
 if(!make.trim()||!model.trim())return null;
 return new URLSearchParams({market:'japan',make,model}).toString();
}

/** Invalidate only the dependent code when its make/model/source changes.
 * A URL restoring an explicit chassis does not pass through this edit helper. */
export function changedJapanChassisScope<T extends {make:string;model:string;market:string;stock:string;chassis:string}>(current:T,next:T):T {
 return current.make!==next.make||current.model!==next.model||current.market!==next.market||current.stock!==next.stock
  ?{...next,chassis:''}:next;
}
