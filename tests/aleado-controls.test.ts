import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCollectionControls,collectionWorkflowEnabled,collectionEnabled} from '../apps/web/lib/catalog/collection-controls-schema';
import {validateCollectionControls} from '../apps/web/lib/catalog/collection-controls';

test('Legacy owner settings remain independent of the Aleado import',()=>{
 const old=defaultCollectionControls();
 delete old.sources.aleado_japan_feed;
 old.revision=7;
 old.sources.ajes_japan_feed.enabled=true;
 old.sources.akebono_green.enabled=false;
 old.sources.encar_feed.enabled=false;
 const next=validateCollectionControls(structuredClone(old));
 const {aleado_japan_feed,...other}=next.sources;
 assert.deepEqual({...next,sources:other},old);
 assert.equal(aleado_japan_feed.enabled,false);
 assert.equal(collectionWorkflowEnabled(next,'japan'),false);
 aleado_japan_feed.enabled=true;
 assert.equal(collectionWorkflowEnabled(next,'japan'),true);
 assert.equal(collectionWorkflowEnabled(next,'green'),false);
 assert.equal(collectionEnabled(next,'ajes_japan_feed'),true);
 next.markets.japan.enabled=false;
 assert.equal(collectionWorkflowEnabled(next,'japan'),false);
 assert.equal(next.sources.aleado_japan_feed.enabled,true);
});
