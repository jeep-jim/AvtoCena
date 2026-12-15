import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {previewResponse} from '../apps/web/app/share-preview/[token]/response';
const require=createRequire(import.meta.url);
const {unstable_getResponseFromNextConfig,isRewrite,getRewrittenUrl}=require('next/experimental/testing/server');
const nextConfig=require('../apps/web/next.config.js');
const url='https://avtocena.com/s/abCD0123456789-_';

test('only messenger requests for short links receive the compact document',async()=>{
  for(const agent of ['TelegramBot (like TwitterBot)','WhatsApp/2.24 A','facebookexternalhit/1.1','MAX','Mozilla/5.0']){
    for(const address of [url,url.replace('/s/','/cars/'),url+'x']){
      const response=await unstable_getResponseFromNextConfig({url:address,headers:{'user-agent':agent},nextConfig});
      const compact=address===url&&!['MAX','Mozilla/5.0'].includes(agent);
      assert.equal(isRewrite(response),compact,agent+' '+address);
      if(compact)assert.equal(getRewrittenUrl(response),url.replace('/s/','/share-preview/'));
    }
  }
});
test('car and selection previews put one escaped image and text first without scripts or redirects',async()=>{
  for(const path of ['/dealers/example?city=A&make=B#catalog','/cars/offer/example?share=3']){
    const photo='https://avtocena.com/api/example?a=1&format=jpeg';
    const response=previewResponse({path,metadata:{openGraph:{url,title:'A"><script>',description:'B & C',
      images:[{url:photo,secureUrl:photo,type:'image/jpeg',alt:'D'},'https://example.com/unused']}}});
    const html=await response.text();
    assert.equal(response.status,200);
    assert.equal(response.headers.get('location'),null);
    assert.match(response.headers.get('cache-control')!,/no-store/);
    assert.doesNotMatch(html,/<script|unused|refresh/i);
    assert.match(html,/A&quot;&gt;&lt;script&gt;/);
    assert.match(html,/B &amp; C/);
    assert.ok(html.includes(path.replace('&','&amp;')));
    assert.ok(html.includes('a=1&amp;format=jpeg'));
    for(const key of ['title','description','image','url']){
      assert.equal(html.split('property="og:'+key+'"').length,2);
      assert.ok(Buffer.from(html).subarray(0,2048).includes('property="og:'+key+'"'));
    }
  }
  assert.equal(previewResponse(null).status,200);
  assert.match(await previewResponse(null).text(),/<head><meta name="robots" content="noindex,nofollow"><\/head>/);
});
