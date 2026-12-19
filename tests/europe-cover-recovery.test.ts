import test from 'node:test';
import assert from 'node:assert/strict';
import {europeCoverAllowed,europeGalleryCover,europeCoverRetry,sharedEuropeArtwork} from '../apps/web/lib/catalog/europe-cover';
const url=(id:string)=>'https://img.classistatic.de/api/v1/mo-prod/images/'+id.slice(0,2)+'/'+id+'?rule=mo-1024.jpg';
const photo=url('9497dad5-ca98-4404-9f94-3ab527279544');
const art=url('3ed6de7c-85d6-4ad8-86c1-3cf164120f92');
test('European artwork is excluded by media identity regardless of thumbnail size',()=>{
 for(const key of ['cda45fb3-52a7-4c27-b347-a2fb37905066','896df30d-592b-45ce-baab-40452ce61b8c','76739da8-a3ca-4f18-ad8c-3654e2a8ece9','3ed6de7c-85d6-4ad8-86c1-3cf164120f92','63e53441-6755-4461-b4da-49cb77870013']){
  assert.equal(europeCoverAllowed(url(key)),false);
  assert.equal(europeCoverAllowed(url(key).replace('1024','640')),false);
 }
 assert.equal(europeGalleryCover([{url:art},{url:photo}]),photo);
 assert.equal(europeGalleryCover([{url:art}]),'');
 assert.equal(europeGalleryCover(undefined),'');
 assert.equal(europeCoverAllowed(''),false);
});
test('repeat covers across offers are distinguished from repeated renderings of one offer',()=>{
 const card=(id:string)=>({id,projection:{cardImageUrl:photo}});
 assert.equal(europeCoverAllowed(photo,sharedEuropeArtwork([card('a'),card('a')])),true);
 assert.equal(europeCoverAllowed(photo,sharedEuropeArtwork([card('a'),card('b')])),false);
});
test('retry changes only the same photo size and leaves signed or unrelated URLs alone',()=>{
 assert.equal(europeCoverRetry(photo),photo.replace('1024','640'));
 assert.equal(europeCoverRetry(photo+'&token=x'),'');
 assert.equal(europeCoverRetry(photo.replace('img.classistatic.de','example.com')),'');
 assert.equal(europeCoverRetry('/api/catalog/photo/signed'),'');
});
