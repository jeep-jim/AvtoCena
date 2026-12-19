import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogOfferTitle} from '../apps/web/lib/catalog/presentation';

test('Georgia 900410 keeps one model name and the actual trim',()=>{
 const row={market:'georgia',make:'Chevrolet',model:'Trail Blazer',trim:'Chevrolet Trailblazer'};
 assert.equal(catalogOfferTitle(row),'Chevrolet Trail Blazer');
 assert.equal(catalogOfferTitle({...row,trim:'Trailblazer RS AWD'}),'Chevrolet Trail Blazer RS AWD');
 assert.equal(catalogOfferTitle({...row,model:'Trailblazer',trim:'Trail Blazer LT'}),'Chevrolet Trailblazer LT');
 assert.equal(catalogOfferTitle({...row,editorialTitle:'Chevrolet Trailblazer'}),'Chevrolet Trailblazer');
 assert.equal(catalogOfferTitle({...row,make:'Mazda',model:'CX-5',trim:'CX5 Premium'}),'Mazda CX-5 Premium');
 assert.equal(catalogOfferTitle({...row,make:'Mazda',model:'CX-5',trim:'CX50 Premium'}),'Mazda CX-5 CX50 Premium');
 assert.equal(row.trim,'Chevrolet Trailblazer');
});
