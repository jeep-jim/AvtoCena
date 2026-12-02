import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberFilterScroll,restoreFilterScroll} from '../apps/web/lib/catalog/filter-scroll';
test('filter restoration is synchronous, waits for body unlock, and tracks the catalog when dealer hero disappears',()=>{
 const saved=Object.fromEntries(['window','document','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 let y=1400,top=1000;const calls:number[]=[];
 const location={origin:'https://avtocena.com',href:'https://avtocena.com/dealers/test'};
 const body={style:{position:'',top:''}};
 Object.assign(globalThis,{location,document:{body,querySelector:()=>({getClientRects:()=>[{}],getBoundingClientRect:()=>({top:top-y})})},window:{get scrollY(){return y;},setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},dispatchEvent(){},scrollTo({top}:any){calls.push(top);y=top;}}});
 try{
  rememberFilterScroll('/dealers/test?market=china');location.href+='?market=china';top=100;
  body.style.position='fixed';body.style.top='-1400px';restoreFilterScroll();assert.equal(calls.length,0);
  body.style.position='';restoreFilterScroll();assert.deepEqual(calls,[500]);
  restoreFilterScroll();assert.equal(calls.length,1);
  rememberFilterScroll('/dealers/test?market=china&make=Kia');location.href+='&make=Kia';restoreFilterScroll();assert.deepEqual(calls,[500,500]);
 }finally{for(const [k,v] of Object.entries(saved))if(v)Object.defineProperty(globalThis,k,v);else delete (globalThis as any)[k];}
});

test('delayed response after closing a fixed-body sheet uses the original document anchor',async()=>{
 const {lockFilterScrollAnchor}=await import('../apps/web/lib/catalog/filter-scroll');
 const saved=Object.fromEntries(['window','document','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 let y=900;const calls:number[]=[];const location={origin:'https://avtocena.com',href:'https://avtocena.com/dealers/test'};
 const body={style:{position:'',top:''}};
 Object.assign(globalThis,{location,document:{body,querySelector:()=>({getClientRects:()=>[{}],getBoundingClientRect:()=>({top:body.style.position==='fixed'?-400:1100-y})})},window:{get scrollY(){return y;},setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},dispatchEvent(){},scrollTo({top}:any){calls.push(top);y=top;}}});
 try{
  const unlock=lockFilterScrollAnchor();body.style.position='fixed';body.style.top='-900px';y=0;
  rememberFilterScroll('/dealers/test?budget=3100000');
  body.style.position='';body.style.top='';y=900;unlock();
  location.href+='?budget=3100000';y=0;restoreFilterScroll();
  assert.deepEqual(calls,[900],'temporary fixed-body geometry must not add a false 600px displacement');
 }finally{for(const [k,v] of Object.entries(saved))if(v)Object.defineProperty(globalThis,k,v);else delete (globalThis as any)[k];}
});

test('desktop display:contents wrapper restores relative to the rendered catalog heading',()=>{
 const saved=Object.fromEntries(['window','document','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 let y=900,headingTop=1000;const calls:number[]=[];
 const location={origin:'https://avtocena.com',href:'https://avtocena.com/dealers/test?selection=1'};
 const body={style:{position:'',top:''}};
 const heading={getClientRects:()=>[{}],getBoundingClientRect:()=>({top:headingTop-y})};
 const hiddenHeading={getClientRects:()=>[]};
 const catalog={getClientRects:()=>[],getBoundingClientRect:()=>({top:0}),querySelectorAll:()=>[hiddenHeading,heading]};
 Object.assign(globalThis,{location,document:{body,querySelector:()=>catalog},window:{get scrollY(){return y;},setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},dispatchEvent(){},scrollTo({top}:any){calls.push(top);y=top;}}});
 try{
  rememberFilterScroll('/dealers/test?selection=1&make=Honda');
  location.href+='&make=Honda';y=0;restoreFilterScroll();
  assert.deepEqual(calls,[900],'zero wrapper rect cannot cancel restoration after navigation resets scroll');
  rememberFilterScroll('/dealers/test?selection=1&make=Honda&model=Fit');
  location.href+='&model=Fit';headingTop=1150;y=0;restoreFilterScroll();
  assert.deepEqual(calls,[900,1050],'the same visible catalog position survives preceding content changing height');
 }finally{for(const [k,v] of Object.entries(saved))if(v)Object.defineProperty(globalThis,k,v);else delete (globalThis as any)[k];}
});
