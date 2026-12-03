import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {registerHooks} from 'node:module';

export const PROFILE = Object.freeze({
  base: '7ebd813acfa60f937959d1ba6a0c006ffdd5d619',
  branch: 'work/dealer-scroll-investigation-20261203',
  runtime: '9171d1b33d5ba543c2ee81b9bd83761a0ef9649a',
  tree: '2ff28e4af54110e2ade95b939e9ca18db2ffedd0',
  workflow: '.github/workflows/dealer-scroll-investigation-20261203.yml',
  loader: 'scripts/diagnostics/dealer-scroll-probe-loader.mjs',
  test: 'tests/browser/dealer-selection.mjs',
  testSha256: '65c0c5800c1578262d9d8ec561e0482847892b0458e270b7037dde6d0d706051',
  fixture: 'tests/browser/dealer-selection-fixture.tsx',
  fixtureSha256: 'c44306350bcbef2f2e43a4fd4daf145dbfa31841047226ea23485ad88edf5e85',
});
const P = PROFILE, ROOT = fileURLToPath(new URL('../../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const need = (value, code) => { if (!value) throw Error('dealer_scroll_probe_' + code); };
const git = (root, args) => execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects',
  '-c', 'core.fsmonitor=false', ...args], {cwd:root, encoding:'utf8', stdio:['ignore','pipe','pipe'],
  timeout:15000, maxBuffer:256*1024, env:{PATH:'/usr/bin:/bin'}});

export function verifyRuntime(root) {
  need(git(root, ['rev-parse','HEAD']).trim() === P.runtime
    && git(root, ['rev-parse','HEAD^{tree}']).trim() === P.tree, 'runtime');
  git(root, ['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
  for (const [file, expected] of [[P.test,P.testSha256],[P.fixture,P.fixtureSha256]])
    need(hash(fs.readFileSync(path.join(root,file))) === expected, 'source');
  return {runtimeSha:P.runtime,runtimeTreeSha:P.tree,originalTestSha256:P.testSha256,fixtureSha256:P.fixtureSha256};
}

export function verifyNativeInvocation(environment = process.env) {
  const ref = 'refs/heads/' + P.branch;
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena'
    && environment.GITHUB_REPOSITORY_ID === '1289722938' && environment.GITHUB_REF === ref
    && environment.GITHUB_EVENT_NAME === 'push' && environment.GITHUB_JOB === 'diagnose'
    && environment.GITHUB_RUN_ATTEMPT === '1' && /^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '')
    && environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/' + P.workflow + '@' + ref
    && /^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? ''), 'invocation');
  need(git(ROOT, ['rev-parse','HEAD']).trim() === environment.GITHUB_SHA, 'controller');
  git(ROOT, ['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
  const parents = git(ROOT, ['cat-file','commit','HEAD']).split('\n\n',1)[0].split('\n').filter(x=>x.startsWith('parent '));
  need(parents.length === 1 && parents[0] === 'parent ' + P.base, 'parent');
  const changes = git(ROOT, ['diff','--no-ext-diff','--no-textconv','--no-renames','--name-status','-z',P.base,'HEAD','--']).split('\0');
  need(changes.length === 5 && changes[0] === 'A' && changes[2] === 'A' && changes[4] === ''
    && [changes[1],changes[3]].sort().join('\n') === [P.workflow,P.loader].sort().join('\n'), 'scope');
  const event = JSON.parse(fs.readFileSync(environment.GITHUB_EVENT_PATH,'utf8'));
  need(event.ref === ref && event.after === environment.GITHUB_SHA && event.deleted === false && event.forced === false
    && (event.created === true && event.before === '0'.repeat(40) || event.created === false && event.before === P.base), 'push');
  return {controllerSha:environment.GITHUB_SHA,baseSha:P.base,runId:environment.GITHUB_RUN_ID,attempt:'1'};
}

/** Passive listeners only: no method replacement, scroll/focus/history writes,
 * animation frames, timers, waits, retries or source-response substitution. */
function installPassiveProbe() {
  const rows = [], maximum = 512; let dropped = 0;
  const fixed = value => Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
  const rect = node => { if (!node) return null; const r=node.getBoundingClientRect();
    return {x:fixed(r.x),y:fixed(r.y),width:fixed(r.width),height:fixed(r.height)}; };
  const category = node => !(node instanceof Element) ? 'none'
    : node.matches('input[aria-label="Название подборки"]') ? 'caption'
    : node.matches('input[aria-label="Ссылка на подборку"]') ? 'prepared-link'
    : node.matches('button[data-ac-mobile-close="1"]') ? 'filter-close'
    : node.closest('.ac-mobile-filter-sheet') ? 'filter-sheet'
    : node.closest('[data-selection-dock]') ? 'selection-dock' : 'other';
  const push = (kind, extra = null) => {
    try {
      const body=document.body, catalog=document.getElementById('catalog');
      const dock=document.querySelector('[data-selection-dock]');
      const caption=document.querySelector('input[aria-label="Название подборки"]');
      const top=body && /^-?\d+(?:\.\d+)?px$/.test(body.style.top) ? Number.parseFloat(body.style.top) : null;
      const row={epochMs:Date.now(),performanceMs:fixed(performance.now()),kind,extra,scrollY:fixed(scrollY),
        bodyFixed:body?.style.position==='fixed',bodyTopPx:top,capturedScrollY:top===null?null:-top,
        viewportHeight:fixed(innerHeight),scrollHeight:fixed(document.documentElement?.scrollHeight),
        catalog:rect(catalog),dock:rect(dock),dockHidden:dock?.hidden??null,caption:rect(caption),
        captionEmpty:caption instanceof HTMLInputElement?caption.value.length===0:null,
        active:category(document.activeElement),
        history:{overlay:Boolean(history.state?.acOverlayStep),position:Number.isSafeInteger(history.state?.acBackPosition)?history.state.acBackPosition:null,
          restoration:history.scrollRestoration==='manual'?'manual':'auto'},
        catalogHash:location.hash==='#catalog'};
      rows.push(row);if(rows.length>maximum){rows.shift();dropped++;}
    } catch { /* Observation must never affect the original scenario. */ }
  };
  Object.defineProperty(window,'__dealerScrollProbeExport',{value:()=>({version:1,maximum,dropped,events:rows.slice()})});
  const eventNames=['scroll','scrollend','focusin','focusout','click','input','popstate','hashchange',
    'avtocena:dealer-selection','avtocena:dealer-selection-open','avtocena:dealer-selection-filters','avtocena:dealer-section','fixture:navigate'];
  for(const name of eventNames) window.addEventListener(name,event=>{
    const target=category(event.target);
    if(name==='input'&&target!=='caption')return;
    push('event:'+name,{target,...(name==='avtocena:dealer-selection'&&typeof event.detail?.filtersOpen==='boolean'
      ?{filtersOpen:event.detail.filtersOpen}:{})});
  },{capture:true,passive:true});
  document.addEventListener('DOMContentLoaded',()=>{
    try {
      const watched=new Map(), resize=new ResizeObserver(entries=>{
        for(const entry of entries){const name=[...watched].find(([,node])=>node===entry.target)?.[0];
          if(name)push('resize',{target:name,width:fixed(entry.contentRect.width),height:fixed(entry.contentRect.height)});}
      });
      const discover=()=>{for(const [name,selector] of [['body','body'],['catalog','#catalog'],['dock','[data-selection-dock]'],['caption','input[aria-label="Название подборки"]']]){
        const node=document.querySelector(selector),old=watched.get(name);if(node===old)continue;
        if(old)resize.unobserve(old);if(node){watched.set(name,node);resize.observe(node);}else watched.delete(name);
      }};
      new MutationObserver(records=>{
        if(records.some(row=>row.type==='childList'))discover();
        if(records.some(row=>row.target===document.body&&row.type==='attributes'))push('body-style');
      }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
      discover();push('dom-ready');
    } catch { /* Observation must never affect the original scenario. */ }
  },{once:true});
}

/** Insert observations around existing code only. Removing the inserted bytes
 * must recover the exact original test; its assertions and awaits stay intact. */
export function instrumentDealerSelection(original) {
  need(hash(original) === P.testSha256, 'test_hash');
  let transformed=original;const insertions=[];
  const insertAfter=(anchor,addition)=>{
    need(transformed.split(anchor).length === 2,'anchor');
    transformed=transformed.replace(anchor,anchor+addition);insertions.push(addition);
  };
  insertAfter('const out = "artifacts/dealer-selection";', '\nconst __dealerProbeCheckpoints=[];');
  insertAfter('await page.addInitScript(()=>{', '\n('+installPassiveProbe.toString()+')();\n');
  insertAfter("const beforeClose=await page.evaluate(()=>{window.scrollTo({top:900,behavior:'instant'});return window.scrollY;});",
    "__dealerProbeCheckpoints.push({epochMs:Date.now(),width,method,beforeClose:Number.isFinite(beforeClose)?beforeClose:null});");
  const capture=`try{const __probe=await page.evaluate(()=>window.__dealerScrollProbeExport?.()??null);
    const __record={version:1,kind:'dealer-scroll-diagnostic-v1',diagnosticOnly:true,acceptanceProof:false,
      runtimeSha:'${P.runtime}',originalTestSha256:'${P.testSha256}',width,
      checkpoints:__dealerProbeCheckpoints.filter(row=>row.width===width),probe:__probe};
    const __bytes=JSON.stringify(__record);if(Buffer.byteLength(__bytes)<=1024*1024)
      fs.writeFileSync(\x60\x24{out}/scroll-probe-\x24{width}.json\x60,__bytes+'\\n');
    else fs.writeFileSync(\x60\x24{out}/scroll-probe-\x24{width}.json\x60,JSON.stringify({diagnosticOnly:true,acceptanceProof:false,status:'capture_limit',width})+'\\n');
  }catch{try{fs.writeFileSync(\x60\x24{out}/scroll-probe-\x24{width}.json\x60,JSON.stringify({diagnosticOnly:true,acceptanceProof:false,status:'capture_unavailable',width})+'\\n');}catch{}}`;
  insertAfter('finally{report.pageErrors.push(...errors);writeReport();',capture);
  let restored=transformed;
  for(const insertion of insertions.toReversed()){
    need(restored.split(insertion).length===2,'insert_identity');restored=restored.replace(insertion,'');
  }
  need(restored===original,'original_preservation');
  return transformed;
}

export function selfTest(runtimeRoot) {
  const source=fs.readFileSync(path.join(runtimeRoot,P.test),'utf8'),instrumented=instrumentDealerSelection(source);
  assert.throws(()=>instrumentDealerSelection(source+'\n'),/test_hash/);
  for(const anchor of ["await page.waitForFunction(y=>Math.abs(scrollY-y)<3,beforeClose)",
    "await page.waitForFunction(y=>Math.abs(scrollY-y)<3,y)","for(const method of ['button','back'])"])
    assert.equal(instrumented.split(anchor).length,source.split(anchor).length,anchor);
  const probe=installPassiveProbe.toString();
  for(const forbidden of [/\.scrollTo\s*\(/,/\.scrollIntoView\s*\(/,/\.focus\s*\(/,/\.blur\s*\(/,
    /requestAnimationFrame\s*\(/,/setTimeout\s*\(/,/setInterval\s*\(/,/history\.(?:pushState|replaceState|go|back)\s*\(/,
    /(?:window|Element\.prototype)\.[A-Za-z]+\s*=/,/location\.(?:href|search|pathname)/,/innerText|textContent|outerHTML|innerHTML/])
    assert(!forbidden.test(probe),String(forbidden));
  need(instrumented.includes('diagnosticOnly:true,acceptanceProof:false'),'diagnostic');
  return {verified:true,diagnosticOnly:true,acceptanceProof:false,originalTestSha256:hash(source),
    instrumentedTestSha256:hash(instrumented),insertOnly:true,originalAssertionsPreserved:true,passiveProbeChecksPassed:true};
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    need(process.argv.length===4&&['--verify-native','--self-test'].includes(process.argv[2]),'arguments');
    const runtimeRoot=path.resolve(process.argv[3]);
    const binding=process.argv[2]==='--verify-native'?{...verifyNativeInvocation(),...verifyRuntime(runtimeRoot)}:{};
    console.log(JSON.stringify({...binding,...selfTest(runtimeRoot)}));
  }catch(error){console.error(error instanceof Error&&/^dealer_scroll_probe_[a-z_]+$/.test(error.message)
    ?error.message:'dealer_scroll_probe_verification_failed');process.exitCode=1;}
}else{
  verifyNativeInvocation();verifyRuntime(process.cwd());
  const target=new URL(P.test,'file://'+process.cwd()+'/').href;
  registerHooks({load(url,context,nextLoad){const result=nextLoad(url,context);
    return url===target?{...result,source:instrumentDealerSelection(String(result.source))}:result;
  }});
}
