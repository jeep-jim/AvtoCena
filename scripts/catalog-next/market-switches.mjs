import {COLLECTION_MARKETS,COLLECTION_SOURCES,defaultCollectionControls} from '../../apps/web/lib/catalog/collection-controls-schema.ts';
import {validateCollectionControls} from '../../apps/web/lib/catalog/collection-controls.ts';

// Validate a read-only projection with the same rules as the editor. No
// synthesized switch for a different market escapes the projection.
export function marketSwitches(saved,market){
  if(!COLLECTION_MARKETS.some(row=>row.id===market)||!saved || !saved.markets || !saved.sources
    ||typeof saved.markets!=='object'||typeof saved.sources!=='object'
    ||Array.isArray(saved.markets)||Array.isArray(saved.sources))throw Error('invalid_collection_controls');
  const local=defaultCollectionControls();
  const legacy=market==='green'&&!Object.hasOwn(saved.markets,'green');
  local.markets[market]=saved.markets[legacy?'japan':market];
  const ids=COLLECTION_SOURCES.filter(source=>source.market===market).map(source=>source.id);
  if(market==='europe')ids.push('mobilede_feed');
  for(const id of ids){
    if(Object.hasOwn(saved.sources,id))local.sources[id]=saved.sources[id];
    else delete local.sources[id];
  }
  const checked=validateCollectionControls({...saved,markets:local.markets,sources:local.sources});
  return {version:checked.version,markets:{[market]:checked.markets[market]},
    sources:Object.fromEntries(ids.filter(id=>checked.sources[id]).map(id=>[id,checked.sources[id]]))};
}
