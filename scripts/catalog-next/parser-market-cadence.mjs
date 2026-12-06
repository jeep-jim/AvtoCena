import {parserMarketScope} from './parser-market-scope.mjs';
export const PARSER_REFRESH_HOURS = Object.freeze({green:72,georgia:48});
/** Reprocessing saved source bytes never advances their observation date. */
export function parserMarketRefreshDecision({market,accepted=null,intent=null,now=new Date().toISOString()}={}) {
  parserMarketScope(market);
  const clock=Date.parse(now);
  if(!Number.isFinite(clock))throw Error('parser_cadence_input');
  if(intent?.status==='prepared')return {due:false,reason:'reconcile_intent',dueAt:null};
  if(!accepted)return {due:true,reason:'initial',dueAt:now};
  if(accepted.market!==market)throw Error('parser_cadence_market');
  const observed=Date.parse(accepted.current?.sourceObservedAt);
  if(!Number.isFinite(observed)||observed>clock)throw Error('parser_cadence_observation');
  const dueAt=new Date(observed+PARSER_REFRESH_HOURS[market]*60*60*1000).toISOString(),due=clock>=Date.parse(dueAt);
  return {due,reason:due?'source_due':'not_due',dueAt};
}
