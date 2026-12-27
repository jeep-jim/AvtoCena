import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyShareField,shareMessage} from '../apps/web/components/sharing/share-message.ts';
for(const title of ['Mazda CX-50 Xingye — 2024, 2,0 л — 3 806 894 ₽','Подборка Top Avto']){
 test(title,()=>{
  const url='https://avtocena.com/s/p5bF_LAV-wh1thfd?v=6';
  let text='', intercepted=false;
  const field={value:url,selectionStart:0,selectionEnd:url.length};
  const event={currentTarget:field,clipboardData:{setData:(type,value)=>{assert.equal(type,'text/plain');text=value;}},preventDefault:()=>intercepted=true};
  copyShareField(event,title);
  assert.equal(text,title+'\n'+url);
  assert.equal(text,shareMessage(title,url));
  assert.ok(intercepted);
  intercepted=false;
  field.selectionStart=2;
  copyShareField(event,title);
  assert.equal(intercepted,false);
 });
}
