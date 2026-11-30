import {createHash} from 'node:crypto';

export const JAPAN_CATALOG_UI_CONTRACT = 'japan-catalog-ui-browser-v1';
const ORIGIN='https://avtocena.com',CITY='Новокузнецк',MAKE='Audi',CARD='article.ac-catalog-card,article.ac-catalog-list-row';
const BRANDS=[['Audi','audi'],['Mercedes-Benz','mercedes-benz'],['Alfa Romeo','alfa-romeo']];
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const need=(value,code)=>{if(!value)throw Error('japan_browser_catalog_ui_'+code);};
const sourceHash=hash(JSON.stringify({city:CITY,make:MAKE,market:'japan'}));

function cursor(value,page=2){
 const m=/^j2\.([ku])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})$/.exec(value||'');
 need(m&&Number(m[2])<=1_000_000&&Number(m[3])<=24&&Number(m[4])===page&&(Number(m[3])===0)===(m[7]==='-'),'cursor');
 return {phase:m[1],sourcePage:Number(m[2]),skip:Number(m[3]),query:m[5],epoch:m[6],membership:m[7]};
}
function forward(a,b){return a.query===b.query&&a.epoch===b.epoch&&(a.phase==='k'&&b.phase==='u'||a.phase===b.phase&&(b.sourcePage>a.sourcePage||b.sourcePage===a.sourcePage&&b.skip>a.skip&&b.membership===a.membership));}
export function japanCatalogUiSelection(value,{market='japan',power=true,append=false,expectedCursor}={}){
 const url=new URL(value,ORIGIN),q=url.searchParams,pathMake=url.pathname==='/cars/japan/Audi';
 need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&['all','japan'].includes(market)
  &&(market==='all'?url.pathname==='/cars':['/cars','/cars/japan','/cars/japan/Audi','/api/catalog/search'].includes(url.pathname))
  &&[...q.keys()].every(key=>['city','make','market','powerTo','page','pageSize','after','marketPage','view'].includes(key)&&q.getAll(key).length===1)
  &&q.get('city')===CITY&&(pathMake?(!q.has('make')||q.get('make')===MAKE):q.get('make')===MAKE)
  &&(market==='all'?!q.has('market'):url.pathname.startsWith('/cars/japan')?(!q.has('market')||q.get('market')==='japan'):q.get('market')==='japan')
  &&(power?q.get('powerTo')==='160':!q.has('powerTo'))&&(!q.has('pageSize')||q.get('pageSize')==='24')
  &&(!q.has('marketPage')||q.get('marketPage')==='1')&&(!q.has('view')||['grid','list'].includes(q.get('view'))),'selection');
 if(!append){need(!q.has('after')&&(!q.has('page')||q.get('page')==='1'),'first_page');return null;}
 const after=q.get('after');need(power&&market==='japan'&&q.get('page')==='2'&&cursor(after)&&(expectedCursor===undefined||after===expectedCursor),'emitted_cursor');return after;
}
export function verifyJapanCatalogUiAggregate(value,now=Date.now()){
 need(value&&natural(value.total)&&value.total>0&&value.numericLabel===true&&Array.isArray(value.sections)&&value.sections.length>=1&&value.sections.length<=7,'aggregate');
 const markets=['japan','china','korea','uae','europe','georgia','green'],sections=value.sections;
 need(new Set(sections.map(row=>row.market)).size===sections.length&&sections.every(row=>markets.includes(row.market)&&natural(row.total)&&row.numericLabel===true),'sections');
 const japan=sections.find(row=>row.market==='japan'),count=japan?.sourceCount,time=Date.parse(count?.observedAt);
 need(japan&&['source-upper-bound','source-candidates'].includes(japan.precision)&&count?.proofKind==='japan-source-count'
  &&count.requestedQueryHash===sourceHash&&count.sourceTotal===japan.total&&natural(count.loadedCount)&&count.loadedCount<=6&&japan.total>=count.loadedCount
  &&count.status===(japan.precision==='source-upper-bound'?'bounded':'source')&&Number.isFinite(time)&&time<=now&&now-time<30*60_000
  &&sections.filter(row=>row.market!=='japan').every(row=>row.precision==='exact'),'section_provenance');
 const sum=sections.reduce((total,row)=>total+row.total,0);
 need(natural(sum)&&sum===value.total&&value.sectionSum===sum&&value.precision===japan.precision
  &&value.sourcePrecisionPreserved===true&&value.exactAdmittedTotalClaimed===false,'aggregate_sum');return value;
}
export function verifyJapanCatalogUiAppend({before,items,after}){
 const check=rows=>{let unknown=false;need(Array.isArray(rows)&&[24,48].includes(rows.length)&&new Set(rows.map(row=>row?.id)).size===rows.length,'rows');
  for(const row of rows){need(/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(row.id||'')&&row.make===MAKE,'row_identity');
   if(row.powerHp===null)unknown=true;else need(!unknown&&typeof row.powerHp==='number'&&Number.isFinite(row.powerHp)&&row.powerHp>0&&row.powerHp<=160,'power_order');}};
 check(before);check(after);need(before.length===24&&after.length===48&&Array.isArray(items)&&items.length===24,'append');
 const added=items.map(row=>{const s=row?.japanSupplierPower,hp=typeof row?.powerHp==='number'&&row.powerHp>0?row.powerHp:s?.offerId===row?.id&&s.source==='ajes_pw'&&s.unit==='hp'&&natural(s.hp)&&s.hp>0?s.hp:null;
  need(row?.market==='japan'&&String(row.make).trim().toUpperCase()==='AUDI'&&(hp===null?row.japanPowerUnknown===true:row.japanPowerUnknown!==true),'api_identity');return {id:row.id,make:MAKE,powerHp:hp};});
 check(added);need(JSON.stringify(after)===JSON.stringify([...before,...added]),'append_identity');const powers=after.map(row=>row.powerHp);
 return {loadedBefore:24,added:24,loadedAfter:48,duplicateIds:0,oldIdsPreserved:true,orderPreserved:true,allMakesAudi:true,knownBeforeUnknown:true,powerValuesMatchApi:true,
  powers,powersSha256:hash(JSON.stringify(powers)),beforeIdsSha256:hash(JSON.stringify(before.map(row=>row.id))),addedIdsSha256:hash(JSON.stringify(added.map(row=>row.id))),afterIdsSha256:hash(JSON.stringify(after.map(row=>row.id)))};
}
export function verifyJapanCatalogUiLayout(value){
 need(value?.contract==='rendered-catalog-grid-v1'&&value.cards===48&&value.batches===2&&value.nonzeroCards===48
  &&value.blankChildren===0&&value.holes===0&&value.photoRegions===48&&value.blankPhotoRegions===0
  &&natural(value.boundedScrolls)&&value.boundedScrolls>=1&&value.boundedScrolls<=48&&value.photoAvailabilityDiagnosticOnly===true
  &&['decoded','placeholder','pending','failed'].every(key=>natural(value.photos?.[key]))
  &&['decoded','placeholder','pending','failed'].reduce((sum,key)=>sum+value.photos[key],0)===48,'layout');return value;
}
export function japanCatalogUiAcceptancePassed(report){
 try{const p=report?.checks?.catalogUi,now=Date.parse(report?.checkedAt),c=cursor(p?.cursor);need(Number.isFinite(now),'clock');
  const fresh=value=>Number.isFinite(Date.parse(value))&&Date.parse(value)<=now&&now-Date.parse(value)<30*60_000;
  const page=(v,ssr)=>v?.kind===(ssr?'rendered-ssr':'append-api')&&v.shown===24&&v.sourceReceiptsFresh===true&&fresh(v.observedAt)&&natural(v.sourcePages)&&v.sourcePages>=1&&v.sourcePages<=8&&digest(v.receiptsSha256)
   &&(ssr?v.page===1&&v.afterSha256===hash('')&&v.ssrBindingMatched===true:v.status===200&&v.stale===false&&v.partial===false&&v.interrupted===false&&v.scanLimited===false&&v.selectionIncomplete===false&&v.total===null);
  need(report.japanNumericCountRequired===true&&report.japanCatalogUiRequired===true&&report.japanCatalogUiPassed===true&&p.contract===JAPAN_CATALOG_UI_CONTRACT
   &&p.make===MAKE&&p.city===CITY&&p.powerTo===160&&p.documentStatus===200&&p.loadedBefore===24&&p.added===24&&p.loadedAfter===48&&p.duplicateIds===0
   &&p.explicitApiReads===0&&p.ordinaryAppendRequests===1&&p.liveExhaustiveScan===false&&p.pageErrors===0&&p.alerts===0&&p.failedSearchResponses===0
   &&['brandSelectedThroughLogo','japanSelectedThroughUi','powerSelectedThroughUi','canonicalSelection','uniqueBrandChips','oldIdsPreserved','orderPreserved','allMakesAudi','knownBeforeUnknown','powerValuesMatchApi','followedEmittedCursor'].every(key=>p[key]===true)
   &&p.continuationCursor===p.cursor&&page(p.firstPage,true)&&page(p.nextPage,false)&&[p.beforeIdsSha256,p.addedIdsSha256,p.afterIdsSha256,p.powersSha256].every(digest),'proof');
  need(p.nextCursor===null||forward(c,cursor(p.nextCursor,3)),'next_cursor');verifyJapanCatalogUiAggregate(p.aggregate,now);verifyJapanCatalogUiLayout(p.layout);
  need(Array.isArray(p.directory)&&p.directory.length===3&&p.directory.every((row,index)=>row?.brand===BRANDS[index][0]&&row.slug===BRANDS[index][1]&&(index>0&&row.status==='absent'||row.status==='checked'&&row.occurrences===1&&['labelCanonical','hrefCanonical','logoCanonical','decoded'].every(key=>row[key]===true))),'directory');
  need(Array.isArray(p.powers)&&p.powers.length===48&&hash(JSON.stringify(p.powers))===p.powersSha256,'powers');let unknown=false,known=0;
  for(const hp of p.powers){if(hp===null)unknown=true;else{need(!unknown&&typeof hp==='number'&&Number.isFinite(hp)&&hp>0&&hp<=160,'power');known++;}}need(known>0,'known');return true;
 }catch{return false;}
}

export function verifyJapanCatalogUiFreshPage(e,{ssr=false,reads,observedAt}={}){
 const now=Date.now();need(e?.status==='recorded'&&e.limited===false&&e.omitted===0&&e.reason===undefined&&Array.isArray(e.receipts)&&e.receipts.length>=1&&e.receipts.length<=8&&e.received===e.receipts.length
  &&e.receipts.every(r=>r.table==='stats'&&r.kind==='list'&&r.pageSize===24&&r.outcome==='fresh'&&r.reason===undefined&&Number.isFinite(Date.parse(r.observedAt))&&Date.parse(r.observedAt)<=now&&now-Date.parse(r.observedAt)<30*60_000),'fresh_receipts');
 const time=Math.min(...e.receipts.map(r=>Date.parse(r.observedAt)));need(ssr?e.page===1&&e.afterSha256===hash('')&&e.bindingMatched===true:reads===e.receipts.length&&Date.parse(observedAt)===time,'receipt_binding');
 return {kind:ssr?'rendered-ssr':'append-api',observedAt:new Date(time).toISOString(),sourcePages:e.receipts.length,receiptsSha256:hash(JSON.stringify(e.receipts)),sourceReceiptsFresh:true,...(ssr?{page:1,afterSha256:hash(''),ssrBindingMatched:true}:{})};
}
export async function readJapanCatalogUiLayout(view){
 const cards=view.locator('main.ac-ajes-catalog').locator(CARD);let boundedScrolls=0;
 // Fixed 48-card journey: visit each three-card desktop row once. No image or LIST retry.
 for(let i=0;i<48;i+=3){await cards.nth(i).scrollIntoViewIfNeeded({timeout:5_000});await view.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));boundedScrolls++;}
 const value=await view.evaluate(()=>{const cardSelector='article.ac-catalog-card,article.ac-catalog-list-row',root=document.querySelector('main.ac-ajes-catalog'),batches=[...root.querySelectorAll('[data-catalog-batch]')],cards=[...root.querySelectorAll(cardSelector)];
  const visible=node=>{const box=node?.getBoundingClientRect();return Boolean(box&&box.width>0&&box.height>0&&getComputedStyle(node).visibility!=='hidden'&&getComputedStyle(node).display!=='none');};
  let blankChildren=0,holes=0,photoRegions=0,blankPhotoRegions=0;const photos={decoded:0,placeholder:0,pending:0,failed:0};
  for(const batch of batches){const children=[...batch.children],style=getComputedStyle(batch),columns=style.gridTemplateColumns.split(/\s+/).filter(Boolean).length,rowGap=parseFloat(style.rowGap)||0;
   blankChildren+=children.filter(node=>!node.matches(cardSelector)||!node.textContent?.trim()).length;if(style.display!=='grid'||columns<1||columns>4||children.length!==24){holes++;continue;}
   const boxes=children.map(node=>node.getBoundingClientRect());for(let i=0;i<boxes.length;i++){const box=boxes[i],row=Math.floor(i/columns)*columns,previous=row-columns;
    if(Math.abs(box.left-boxes[i%columns].left)>2||Math.abs(box.top-boxes[row].top)>2||previous>=0&&Math.abs(boxes[row].top-Math.max(...boxes.slice(previous,row).map(item=>item.bottom))-rowGap)>2)holes++;}}
  for(const card of cards){
   const media=card.matches('.ac-catalog-list-row')?card.querySelector('.ac-list-photo'):card.querySelector('a>div');
   const recovery=media?.querySelector(':scope > [data-recoverable-photo]');
   const primary=media?.querySelector(':scope > img')??recovery?.querySelector(':scope > img[data-photo-primary="true"]');
   const preview=recovery?.querySelector(':scope > img[data-photo-decoded-preview="true"]');
   const image=[primary,preview].find(visible),failure=recovery?.querySelector(':scope > [data-photo-failure]');
   const status=failure?.querySelector('[role="status"]'),retry=failure?.querySelector('[role="button"][aria-label="Повторить фото"]');
   const recoveryPlaceholder=visible(failure)&&status?.textContent?.trim()==='Фото временно недоступно'
    &&visible(retry)&&retry.getAttribute('tabindex')==='0'&&/^(↻|Повторить фото)$/.test(retry.textContent?.trim()||'');
   const legacyPlaceholder=media&&[...media.querySelectorAll('[role="img"],div,span')].find(node=>!recovery?.contains(node)
    &&/^(Фото временно недоступно|Фото загружается|Нет фото)$/.test(node.textContent?.trim()||'')&&visible(node));
   const placeholder=recoveryPlaceholder||legacyPlaceholder;
   if(visible(media))photoRegions++;if(!visible(media)||!(image&&visible(image)||placeholder))blankPhotoRegions++;
   if(image)photos[image.complete?(image.naturalWidth>0?'decoded':'failed'):'pending']++;else if(placeholder)photos.placeholder++;}
  return {contract:'rendered-catalog-grid-v1',cards:cards.length,batches:batches.length,nonzeroCards:cards.filter(visible).length,blankChildren,holes,photoRegions,blankPhotoRegions,photos,photoAvailabilityDiagnosticOnly:true};});
 return {...value,boundedScrolls};
}
async function ready(view,power){
 const form=view.locator('form.ac-catalog-filter-panel:visible[aria-busy="false"]');await form.waitFor({state:'visible',timeout:60_000});
 await form.locator('button[aria-label="Расширенные фильтры"]:enabled[aria-busy="false"]').waitFor({state:'attached',timeout:30_000});
 need(await form.locator('input[name="make"]').inputValue()===MAKE&&await form.locator('input[name="model"]').inputValue()===''&&(await form.locator('input[name="powerTo"][value="160"]').isChecked())===power,'controls');
 const groups=await view.locator('[aria-label="Выбранные параметры"]:visible').evaluateAll(nodes=>nodes.map(node=>[...node.querySelectorAll('button[aria-label]')].map(button=>button.getAttribute('aria-label')).filter(label=>/^Убрать audi$/i.test(label))));
 need(groups.length>=1&&groups.length<=3&&groups.every(labels=>labels.length===1&&labels[0]==='Убрать Audi'),'brand_chips');return form;
}
async function rows(view,count){
 await view.waitForFunction(({selector,count})=>document.querySelectorAll('main.ac-ajes-catalog '+selector.split(',').join(',main.ac-ajes-catalog ')).length===count&&document.querySelector('main.ac-ajes-catalog [data-japan-loaded-count="'+count+'"]'),{selector:CARD,count},{timeout:60_000});
 return view.locator('main.ac-ajes-catalog').locator(CARD).evaluateAll(nodes=>nodes.map(node=>{const ids=[...new Set([...node.querySelectorAll('a[href]')].flatMap(a=>/\/cars\/offer\/([^/?#]+)/.exec(a.getAttribute('href')||'')?.slice(1)||[]))];
  const title=node.querySelector('.ac-list-identity strong,.line-clamp-2')?.textContent||'',phase=node.getAttribute('data-japan-power-phase'),unknown=node.querySelector('[data-japan-power-unknown="true"]'),powers=[...(node.textContent||'').matchAll(/(\d+(?:[.,]\d+)?)\s*л\.\s*с\./g)].map(m=>Number(m[1].replace(',','.')));
  return {id:ids.length===1?ids[0]:null,make:/^Audi(?:\s|$)/i.test(title.trim())?'Audi':null,powerHp:phase==='known'&&!unknown&&powers.length===1?powers[0]:phase==='unknown'&&unknown?.getClientRects().length&&unknown.textContent?.trim()==='Мощность не указана'?null:-1};}));
}

/** One normal logo/filter/append journey. No independent JSON or supplier reads. */
export async function runJapanCatalogUiBrowser({context,report,capture,onStage,onPage,observeResponse=()=>{},verifyPage,verifyFullPage,verifyPowerPage,pageReadEvidence,readSsrPageEvidence,verifyVehiclePolicy}){
 need(report.japanNumericCountRequired===true&&report.japanCatalogUiRequired===true,'profile');const progress=report.checks.catalogUiProgress={phase:'navigate',explicitApiReads:0,ordinaryAppendRequests:0};
 const stage=value=>{progress.phase=value;onStage('catalog_ui_'+value);};const view=await context.newPage();onPage(view);let errors=0,failed=0;
 view.on('pageerror',()=>{errors++;});view.on('response',response=>{try{const u=new URL(response.url());if(response.request().method()==='GET'&&u.pathname==='/api/catalog/search'&&u.searchParams.get('market')==='japan'&&u.searchParams.get('make')===MAKE&&!u.searchParams.has('countOnly')&&response.status()>=400){failed++;progress.failedSearchStatus=response.status();}}catch{}});
 await view.setViewportSize({width:1440,height:1000});const doc=await view.goto(ORIGIN+'/cars?'+new URLSearchParams({city:CITY}),{waitUntil:'domcontentloaded',timeout:90_000});need(doc?.status()===200,'document');
 stage('logos');const directory=[];for(const [brand,slug] of BRANDS){const links=view.locator('.ac-brand-rail a[title]');const matches=await links.evaluateAll((nodes,brand)=>nodes.filter(n=>(n.getAttribute('title')||'').replace(/^Автомобили | под заказ$/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')===brand.toLowerCase().replace(/[^a-z0-9]/g,'')).map(n=>({title:n.getAttribute('title'),href:n.getAttribute('href')})),brand);
  if(!matches.length&&brand!==MAKE){directory.push({brand,slug,status:'absent'});continue;}need(matches.length===1&&matches[0].title===`Автомобили ${brand} под заказ`,'logo_alias');
  const link=view.locator(`.ac-brand-rail a[title="Автомобили ${brand} под заказ"]`),u=new URL(matches[0].href,ORIGIN);need(u.origin===ORIGIN&&u.pathname==='/cars'&&u.searchParams.get('make')===brand&&u.searchParams.get('city')===CITY&&u.searchParams.size===2&&!u.hash,'logo_href');
  await link.scrollIntoViewIfNeeded();await view.waitForFunction(brand=>{const image=document.querySelector(`.ac-brand-rail a[title="Автомобили ${brand} под заказ"] img`);return image?.complete&&image.naturalWidth>0;},brand,{timeout:15_000});
  const image=await link.locator('img').getAttribute('src'),logo=new URL(image,ORIGIN);need(logo.origin===ORIGIN&&!logo.username&&!logo.password&&!logo.hash&&(new RegExp('^/brand-logos/local/(?:dark|light)/'+slug+'\\.png$').test(logo.pathname)&&!logo.search||logo.pathname==='/api/catalog/brand-logo/'+slug&&['dark','light'].includes(logo.searchParams.get('theme'))&&logo.searchParams.size===1),'logo_path');
  directory.push({brand,slug,status:'checked',occurrences:1,labelCanonical:true,hrefCanonical:true,logoCanonical:true,decoded:true});}
 progress.directory=directory;stage('audi_logo');await view.locator('.ac-brand-rail a[title="Автомобили Audi под заказ"]').click();await view.waitForURL(url=>{try{japanCatalogUiSelection(url.href,{market:'all',power:false});return true;}catch{return false;}},{timeout:60_000});await ready(view,false);
 stage('aggregate');await view.locator('main .ac-catalog-result-count [data-catalog-result-value]').waitFor({state:'visible',timeout:60_000});
 const aggregateHandle=await view.waitForFunction(()=>{const number=value=>{const text=String(value||'').replace(/[\s\u00a0\u202f]/g,'');return /^\d+$/.test(text)?Number(text):null;};const label=document.querySelector('main .ac-catalog-result-count [data-catalog-result-value]');
  const sections=[...document.querySelectorAll('main h2 .ac-market-result-count,main h3 .ac-market-result-count')].map(node=>{const section=node.closest('section'),link=section?.querySelector('a.ac-market-all-link'),url=link?new URL(link.getAttribute('href'),location.origin):null;
   const market=section?.getAttribute('data-japan-auction-rail')==='true'?'japan':section?.getAttribute('aria-label')==='Зелёный угол'?'green':url?.pathname.split('/')[2]||url?.searchParams.get('market');const source=node.closest('[data-japan-count-status]'),status=source?.getAttribute('data-japan-count-status');
   const raw=node.getAttribute('data-catalog-market-count'),sourceTotal=source?.getAttribute('data-japan-source-total'),total=number(raw??sourceTotal),text=source?.querySelector('[data-japan-count-label]')?.textContent??node.textContent;
   return {market,total,precision:source?(status==='bounded'?'source-upper-bound':status==='source'?'source-candidates':'unknown'):'exact',numericLabel:total!==null&&String(text||'').replace(/\s+/g,' ').trim()===String(total).replace(/\B(?=(\d{3})+(?!\d))/g,' '),...(source?{sourceCount:{status,sourceTotal:number(sourceTotal),requestedQueryHash:source.getAttribute('data-japan-count-query-hash'),observedAt:source.getAttribute('data-japan-count-observed-at'),loadedCount:number(source.getAttribute('data-japan-loaded-count')),proofKind:source.getAttribute('data-japan-count-proof')}}:{})};});
  const result={total:number(label?.textContent),sectionSum:sections.reduce((n,row)=>n+Number(row.total),0),precision:label?.closest('[data-catalog-count-precision]')?.getAttribute('data-catalog-count-precision'),numericLabel:Boolean(label),sourcePrecisionPreserved:true,exactAdmittedTotalClaimed:false,sections},japan=sections.find(row=>row.market==='japan');
  // Header and rail counts stream through independent Suspense boundaries.
  return result.total!==null&&result.total===result.sectionSum&&sections.every(row=>row.total!==null&&row.numericLabel)&&japan?.sourceCount?.proofKind==='japan-source-count'&&japan.sourceCount.requestedQueryHash&&japan.sourceCount.observedAt&&japan.sourceCount.loadedCount!==null?result:false;
 },null,{timeout:60_000});const aggregate=await aggregateHandle.jsonValue();await aggregateHandle.dispose();
 progress.aggregate=aggregate;verifyJapanCatalogUiAggregate(aggregate);stage('japan_link');const link=view.locator('[data-japan-auction-rail="true"] a.ac-market-all-link');need(await link.count()===1,'japan_link');japanCatalogUiSelection(await link.getAttribute('href'),{power:false});await link.click();await view.waitForURL(url=>{try{japanCatalogUiSelection(url.href,{power:false});return true;}catch{return false;}},{timeout:60_000});const form=await ready(view,false);
 const prior=await view.locator('main.ac-ajes-catalog').getAttribute('data-japan-source-receipts');stage('power');await form.locator('input[name="powerTo"][value="160"]').check();await view.waitForURL(url=>{try{japanCatalogUiSelection(url.href);return true;}catch{return false;}},{timeout:60_000});await ready(view,true);
 try{await view.waitForFunction(prior=>{const main=document.querySelector('main.ac-ajes-catalog');return main&&main.getAttribute('data-japan-source-receipts')!==prior;},prior,{timeout:60_000});
  const evidence=await readSsrPageEvidence(view,{page:1,after:''});progress.firstPageEvidence=evidence;const firstPage=verifyJapanCatalogUiFreshPage(evidence,{ssr:true}),before=await rows(view,24);const more=view.locator('main.ac-ajes-catalog a.ac-catalog-more[role="button"]');need(await more.count()===1,'append_control');const after=japanCatalogUiSelection(await more.getAttribute('href'),{append:true});cursor(after);progress.cursor=after;stage('append');
  const requestedAt=Date.now(),pending=view.waitForResponse(response=>{try{return response.request().method()==='GET'&&new URL(response.url()).pathname==='/api/catalog/search'&&japanCatalogUiSelection(response.url(),{append:true,expectedCursor:after})===after;}catch{return false;}},{timeout:60_000});pending.catch(()=>{});progress.ordinaryAppendRequests++;await more.click();const response=await pending,received={status:response.status(),data:await response.json().catch(()=>null),headers:await response.allHeaders(),requestedAt,receivedAt:Date.now(),durationMs:Date.now()-requestedAt};observeResponse(received);progress.appendStatus=received.status;
  const next=received.data,options={countAcceptance:report.countAcceptance,query:response.url()};verifyPage(next,received.status,Date.now(),options);verifyFullPage(next,options);verifyPowerPage(next,2,options);verifyVehiclePolicy([next]);need(next.page===2&&next.pageSize===24&&next.items.length===24&&next.total===null&&['partial','stale','interrupted','scanLimited','selectionIncomplete'].every(key=>next[key]===false),'append_page');
  const nextPage=verifyJapanCatalogUiFreshPage(pageReadEvidence(next),{reads:next.reads,observedAt:next.observedAt});if(next.hasMore)need(forward(cursor(after),cursor(next.nextCursor,3)),'next_cursor');else need(next.nextCursor===null,'next_cursor');const append=verifyJapanCatalogUiAppend({before,items:next.items,after:await rows(view,48)});await ready(view,true);japanCatalogUiSelection(view.url());
  stage('layout');const grid=progress.layout=await readJapanCatalogUiLayout(view);verifyJapanCatalogUiLayout(grid);
  const alerts=await view.locator('main.ac-ajes-catalog [role="alert"]').count();need(errors===0&&failed===0&&alerts===0,'errors');report.checks.catalogUi={contract:JAPAN_CATALOG_UI_CONTRACT,make:MAKE,city:CITY,powerTo:160,documentStatus:200,directory,aggregate,layout:grid,...append,
   brandSelectedThroughLogo:true,japanSelectedThroughUi:true,powerSelectedThroughUi:true,canonicalSelection:true,uniqueBrandChips:true,firstPage:{...firstPage,shown:24},nextPage:{...nextPage,status:200,shown:24,stale:false,partial:false,interrupted:false,scanLimited:false,selectionIncomplete:false,total:null},cursor:after,continuationCursor:after,nextCursor:next.nextCursor,followedEmittedCursor:true,explicitApiReads:0,ordinaryAppendRequests:1,liveExhaustiveScan:false,pageErrors:0,alerts:0,failedSearchResponses:0};
  report.japanCatalogUiPassed=true;stage('complete');await capture(view,'japan-canonical-audi-power160-append-desktop');await view.close();onPage(null);return next;
 }catch(error){progress.failureEvidence=await readSsrPageEvidence(view,{page:1,after:''}).catch(()=>null);progress.failedSearchResponses=failed;throw error;}
}
