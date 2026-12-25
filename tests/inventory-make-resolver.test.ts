import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryMakeResolver,presentMakes} from '../apps/web/lib/catalog/inventory-make-resolver';
test('resolve the public selection to the frozen market keys only',()=>{
 const resolve=inventoryMakeResolver(['Mercedes Benz','Benz','Rolls Royce','Mercedes Maybach','Toyota'].map(make=>({make})));
 assert.equal(resolve('Mercedes-Benz'),'Mercedes Benz,Benz');
 assert.equal(resolve('Rolls-Royce,Toyota,Rolls Royce'),'Rolls Royce,Toyota');
 assert.equal(resolve('Mercedes-Maybach'),'Mercedes Maybach');
 assert.equal(resolve('Absent'),'Absent');
 assert.deepEqual(presentMakes(['Toyota','Benz','Unknown','Other','Fiat'],{Toyota:3,Benz:0,Unknown:3,Other:1}),['Toyota']);
});
