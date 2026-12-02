// Complete synthetic on-disk evidence for the real aggregate reader. No browser
// observation is claimed. PNGs are valid grayscale files with CRC and IDAT data.
import fs from 'node:fs/promises';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
import {sharingRestorationNextReport,sharingRestorationOfferReport,sharingRestorationClipboardReport,
  sharingRestorationSelectionReport} from './sharing-restoration-browser-fixture.mjs';
import {staffSelectionEntryReport} from './selection-entry-fixture.mjs';
import {japanChassisReliabilityBrowserReport,chassisReliabilityHash as hash} from './japan-chassis-reliability-fixture.mjs';
import {SELECTION_NAVIGATION_CASES,SELECTION_FILTER_CASES,SELECTION_BRAND_HEIGHT_CHECKS}
  from '../../scripts/catalog-next/selection-usability-browser.mjs';

const times={startedAt:'2026-12-02T12:00:00.000Z',finishedAt:'2026-12-02T12:00:01.000Z'};
const checked=names=>Object.fromEntries(names.map(name=>[name,true]));
const identity=plan=>({runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree});
const source=plan=>({runtimeSha:plan.runtimeSha,runtimeTreeSha:plan.runtimeTree});
const common=(plan,kind)=>({version:1,kind,passed:true,source:source(plan),workingTreeClean:true,...times,
  cases:[],screenshots:[],pageErrors:[],externalRequests:[],routerTransport:'fixture'});
const picture=(name,width,height)=>({path:name,width,height,sha256:'a'.repeat(64),bytes:1000});

function city(plan){return {contract:'prepared-china-detail-city-browser-v1',mode:'local-fixture',passed:true,
  browserVerified:true,...identity(plan),...times,totalCaseCount:12,blockedRequests:[],pageErrors:[],
  cases:[390,1440].flatMap(width=>['guest','staff'].flatMap(audience=>['pinned','preliminary','no-city'].map(scenario=>{
    const pinned=scenario!=='no-city',oldStoredCity=audience==='guest'?'Москва':'Омск';
    return {width,audience,scenario,passed:true,oldStoredCity,unexpectedRequests:[],pageErrors:[],
      screenshots:[`${width}-${audience}-${scenario}-initial.png`,`${width}-${audience}-${scenario}-changed.png`],
      ssrCity:pinned?'Новокузнецк':'',hydratedCity:pinned?'Новокузнецк':oldStoredCity,
      initialTotalRub:pinned?2500000:2380000,initialDeliveryRub:pinned?120000:0,
      initialBreakdown:[{amountRub:2380000},...(pinned?[{amountRub:120000}]:[])],
      priceLabel:scenario==='preliminary'?'Предварительно под ключ':pinned?'Стоимость под ключ':'Ориентир без доставки',
      preliminaryLabelPreserved:true,storagePreserved:true,sameCity:{calculateRequests:0,priceUnchanged:true,breakdownUnchanged:true},
      changedCity:{calculateRequests:1,requestedCity:'Казань',existingCalculatePath:true,totalRub:2600000},
      ...(pinned?{pinnedCityPreserved:true,pinnedPricePreserved:true,pinnedBreakdownPreserved:true,oldCookieIgnored:true,initialCalculateRequests:0}
        :{noCityPreserved:true,storedCityApplied:true,initialCalculateRequests:1})};
  })))};}

function sanctions(plan){return {passed:true,browserVerified:true,mode:'local-fixture',bundleBuilt:true,status:'passed',...identity(plan),...times,
  cases:[390,1440].flatMap(width=>['light','dark'].map(theme=>({width,theme,passed:true,
    ...checked(['realCatalogCard','soldHiddenWithSanctions','soldPreservedWithoutSanctions','duplicatePowerAbsent',
      'cardLinkPreserved','cardNavigationPrevented','codeSearch','unknownCodeEmptyState','focusTrap','focusRestored','escape',
      'backdrop','closeButton','detailGuide','verticalTableScroll','realRoutePreloader','sanctionsRouteLoaderAbsent',
      'normalCardNavigationLoader','brandLogos','smallBrandLabels']),realCatalogPriceVariants:['seller','calculated'],rows:36,codes:75,brands:8,
    mobileGripSwipe:width===390?true:'not-applicable',mobileCardGripSwipe:width===390?true:'not-applicable',horizontalOverflow:false,
    interactionApiRequests:0,supplierRequests:0,externalRequests:0,blockedRequests:[],pageErrors:[],
    screenshots:Array.from({length:6},(_,index)=>`${width}-${theme}-${index}.png`),normalNavigationScreenshot:`${width}-${theme}-navigation.png`,
    brandLogoProof:Array.from({length:8},(_,index)=>({name:`Brand ${index}`,src:`/brand-logos/local/${theme}/${index}.svg`,
      width:100,nameBelowLogo:true,labelSize:11,imageFitsCell:true})),
  })))};}

function corrections(plan){return {version:1,kind:'japan-mini-related-count-browser-v1',mode:'local-fixture',...identity(plan),
  workingTreeClean:true,...times,passed:true,browserVerified:true,externalRequests:[],pageErrors:[],
  cases:[390,1440].map(width=>({viewport:{width,height:850},passed:true,checks:checked(['miniLabel','sourceIdentityAndUrlPreserved',
    'ordinaryBmwAndChinaPreserved','sourceCountPlusStock','precisionMetadata','stale','unknown','unproven','stockUnavailable','zero','duplicateCountAbsent','stockAllLink'])})),
  screenshots:[390,1440].map(width=>({width,height:850,path:width+'-source.png',sha256:'a'.repeat(64)}))};}

function navigation(plan){const report={...common(plan,'selection-navigation-browser-v1'),
  clipboardTransport:'fixture-success-and-denial',realMessengerDeliveryTested:false};
  report.cases=[390,1440].flatMap(width=>Object.entries(SELECTION_NAVIGATION_CASES).map(([name,names])=>({
    id:name+'-'+width,width,checks:checked(names),...(name==='filter-position'?{layout:width===1440?'desktop-display-contents':'mobile-fixed-body'}:{})})));
  report.screenshots=[390,1440].flatMap(width=>[picture('selection-'+width+'.png',width,900),picture('offer-'+width+'.png',width,900)]);
  return report;}
function filters(plan){const report={...common(plan,'selection-filter-usability-browser-v1'),
  chassisRequests:[390,1440].map(width=>({width,market:'japan',make:'Honda',model:'N BOX'})),chassisTransport:'fixture-source-codes',liveSupplierTested:false};
  report.cases=[390,1440].flatMap(width=>Object.entries(SELECTION_FILTER_CASES).map(([name,names])=>({id:name+'-'+width,width,checks:checked(names)})));
  report.cases.push({id:'desktop-brand-height',width:1440,checks:checked(SELECTION_BRAND_HEIGHT_CHECKS),
    geometry:{menuHeight:802,listHeight:708,menuBottom:983,boundary:984,scrollable:true,visibleChoices:12}});
  report.screenshots=[picture('desktop-brand-height.png',1440,1000),...[390,1440].flatMap(width=>[
    picture('japan-codes-'+width+'.png',width,1000),picture('manual-fallback-'+width+'.png',width,1000)])];return report;}

const pngs=new Map();
function png(width,height){
  const key=width+'x'+height;if(pngs.has(key))return pngs.get(key);
  const chunk=(type,data)=>{const body=Buffer.concat([Buffer.from(type),data]);let crc=0xffffffff;
    for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    const size=Buffer.alloc(4),trailer=Buffer.alloc(4);size.writeUInt32BE(data.length);trailer.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([size,body,trailer]);};
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;
  const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.alloc((width+1)*height))),chunk('IEND',Buffer.alloc(0))]);
  pngs.set(key,bytes);return bytes;
}

export async function writeChassisReliabilityAggregateFixture(root,plan){
  const reports={
    'prepared-china-detail-city':city(plan),'dealer-selection':sharingRestorationSelectionReport(plan),
    'japan-sanctions-guide':sanctions(plan),'japan-mini-related-count':corrections(plan),
    'selection-social-preview':sharingRestorationNextReport(plan),'dealer-selection-share-fallback':sharingRestorationClipboardReport(plan),
    'offer-share':sharingRestorationOfferReport(plan),'selection-navigation':navigation(plan),'selection-filter-usability':filters(plan),
    'staff-selection-entry':staffSelectionEntryReport(plan),'japan-chassis-reliability':japanChassisReliabilityBrowserReport(plan),
  };
  for(const [directory,report]of Object.entries(reports)){
    const folder=path.join(root,'artifacts',directory);await fs.mkdir(folder,{recursive:true});
    if(report.screenshots){
      for(const row of report.screenshots){const raw=png(row.width,row.height);row.sha256=hash(raw);
        if(Object.hasOwn(row,'bytes'))row.bytes=raw.length;await fs.writeFile(path.join(folder,row.path),raw);}
    }else if(directory!=='dealer-selection'){
      for(const row of report.cases)for(const name of [...row.screenshots,...(row.normalNavigationScreenshot?[row.normalNavigationScreenshot]:[])])
        await fs.writeFile(path.join(folder,name),png(row.width,850));
    }
    await fs.writeFile(path.join(folder,'results.json'),JSON.stringify(report));
  }
  const report=reports['japan-chassis-reliability'],folder=path.join(root,'artifacts','japan-chassis-reliability');
  return {report,reportPath:path.join(folder,'results.json'),pngPath:path.join(folder,report.screenshots[0].path)};
}
