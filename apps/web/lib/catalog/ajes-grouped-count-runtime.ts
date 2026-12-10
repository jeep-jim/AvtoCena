import 'server-only';
import {createAjesGroupedCountReader} from './ajes-grouped-count';
import {ajesGroupedCountEnabled} from './ajes-grouped-count-acceptance';
import {ajesClient} from './ajes-runtime';
import {assertCollectionEnabled} from './collection-controls';
import {convertToRub} from './rates';

export const readAjesGroupedCountSummary=createAjesGroupedCountReader({
 client:ajesClient,enabled:ajesGroupedCountEnabled,
 assertEnabled:()=>assertCollectionEnabled('ajes_japan_feed'),
 rate:amount=>convertToRub(amount,'JPY'),
});
