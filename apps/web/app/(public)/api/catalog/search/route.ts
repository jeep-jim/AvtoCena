import {aleadoPublished,aleadoSelection} from '@/lib/catalog/aleado-local';
import {attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import {europeLocalRuntimeConfigured,searchLocalEurope} from '@/lib/catalog/europe-local-reader';
import {georgiaLocalRuntimeConfigured,searchLocalGeorgia} from '@/lib/catalog/georgia-local-reader';
import {uaeLocalRuntimeConfigured,searchLocalUae} from '@/lib/catalog/uae-local-reader';
import {koreaLocalRuntimeConfigured,searchLocalKorea} from '@/lib/catalog/korea-local-reader';
import {omitLegacyChinaAggregate,withChinaAggregateAuthority} from '@/lib/catalog/china-public-aggregate';
import {readMixedMarketCounts} from '@/lib/catalog/mixed-market-count';
import {chinaRegcloudRuntimeConfigured} from '@/lib/catalog/china-regcloud-object-reader';
import {chinaLocalRuntimeConfigured,localChinaPublicRates} from '@/lib/catalog/china-local-reader';
import {selectedCatalogMarkets,marketSelectionUrl} from "@/lib/catalog/market-selection";
import {readGreenCornerSelection} from '@/lib/catalog/green-corner';
import {GET as greenSearch} from "@/app/api/catalog/green/route";
import {exactAjesCount} from '@/lib/catalog/ajes-count-display';
import {ajesRequestedCountQueryHash} from '@/lib/catalog/ajes-census';
import {unavailableAjesCountResult} from '@/lib/catalog/ajes-count-unavailable';
import {usesAjesMarket} from '@/lib/catalog/ajes-market-selection';
import {ajesErrorResponse,createAjesPipelineFailureDiagnostic,type AjesPipelineFailureDiagnostic} from '@/lib/catalog/ajes-error-response';
import {readAjesCatalogPage,readAjesCountSummary,withAjesCount} from '@/lib/catalog/ajes-catalog';
import {withAjesPageSettings} from '@/lib/catalog/ajes-settings';
import {japanCatalogSearchParams} from '@/lib/catalog/catalog-filter-query';
import { readCatalogMarketPage } from "@/lib/catalog/market-page";
import { PUBLIC_CATALOG_MARKET_SET } from "@/lib/catalog/runtime-config";
import type { CatalogMarket } from "@/lib/catalog/types";
import { parseEngineCc } from "@/lib/catalog/engine-input";
import { applyActiveBusinessPricingBatch } from "@/lib/catalog/live-business-pricing";
import { NextResponse } from "next/server";
import { loadPublicRateExtras } from "@/lib/catalog/public-rates";
import { countCatalogOffers, readCatalogFacets, searchOffers, projectPreparedChinaFixtureSearch } from "@/lib/catalog/storage";

import {hasPreparedChinaHttpFixture,preparedChinaIndexedModelOnly,readPreparedChinaFixtureList,readPreparedChinaIndexedModel,readPreparedChinaIndexedCity,readPreparedChinaCompatibility,hasIndependentChinaHttpFixture,PreparedChinaCutChanged} from "@/lib/catalog/prepared-china-http-fixture";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function n(v: string | null) {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : undefined;
}

export async function GET(request: Request) {
  const started = performance.now();
  const u = new URL(request.url);
  const p = u.searchParams;
  // Retired AJ selections stop before any market, inventory or supplier read.
  if(p.get('source')==='ajes'&&p.get('market')!=='japan')return NextResponse.json({ok:false,error:'source_retired'},
    {status:410,headers:{'Cache-Control':'no-store'}});
  if(p.get('source')==='existing'&&(p.get('market')==='china'||p.get('market')==='korea'||p.get('market')==='uae'||p.get('market')==='georgia'||p.get('market')==='europe'))p.delete('source');
  const markets=selectedCatalogMarkets(p.get('market'));
  if(markets.length>1&&p.get('countOnly')==='1'){
    // Preserve the incumbent behavior and cache for all other traffic. A new
    // failure policy is needed only when an independent China is selected.
    if(!(chinaRegcloudRuntimeConfigured()||chinaLocalRuntimeConfigured())||!markets.includes('china')){
      const responses=await Promise.all(markets.map(m=>GET(new Request(marketSelectionUrl(u,m),request))));
      const failed=responses.find(r=>!r.ok);if(failed)return failed;
      const parts=await Promise.all(responses.map(r=>r.json()));
      return NextResponse.json({ok:true,total:parts.reduce((sum,p)=>sum+(Number(p.total)||0),0),countIncomplete:parts.some(p=>p.countIncomplete||p.total==null),items:[]},{headers:{'Cache-Control':'private, max-age=15'}});
    }
    const counts=await readMixedMarketCounts(markets,(market,signal)=>GET(new Request(marketSelectionUrl(u,market),{
      method:'GET',headers:request.headers,signal,
    })),{signal:request.signal});
    return NextResponse.json({ok:true,...counts,items:[]},{headers:{'Cache-Control':counts.countIncomplete?'no-store':'private, max-age=15'}});
  }
  if(p.get('stock')==='green'&&(!p.get('market')||p.get('market')==='japan'))return greenSearch(request);
  if(p.get('market')==='japan'&&aleadoPublished()){
    try{
      const page=await aleadoSelection(japanCatalogSearchParams(p));
      return NextResponse.json({ok:true,provider:'aleado',...page,items:p.get('countOnly')==='1'?[]:page.items},{headers:{'Cache-Control':'no-store'}});
    }catch{return NextResponse.json({ok:false,error:'japan_search_unavailable'},{status:503});}
  }
  const chinaPrepared=p.get('market')==='china'&&hasPreparedChinaHttpFixture();
  const koreaPrepared=p.get('market')==='korea'&&koreaLocalRuntimeConfigured();
  const europePrepared=p.get('market')==='europe'&&europeLocalRuntimeConfigured();
  const uaePrepared=p.get('market')==='uae'&&uaeLocalRuntimeConfigured();
  const georgiaPrepared=p.get('market')==='georgia'&&georgiaLocalRuntimeConfigured();
  const existingAjesResponse=async()=>{
  if(await usesAjesMarket(p.get('market'),p.get('source'))&&!(p.get('market')==='japan'&&p.get('stock')==='green')){
    let pipelineFailureDiagnostic:AjesPipelineFailureDiagnostic|undefined;
    let projecting=false;
    try{
      const phases=new Map<string,number>();
      const measure=(stage:string,ms:number)=>{if(Number.isFinite(ms)&&ms>=0)phases.set(stage,(phases.get(stage)||0)+ms);};
      const params=japanCatalogSearchParams(p);
      // This read policy is transport control, never catalogue membership.
      delete params.derivedOnly;
      const countOnly=p.get('countOnly')==='1';
      let countUnavailable:ReturnType<typeof unavailableAjesCountResult>=null;
      const summary=countOnly?await readAjesCountSummary(JSON.stringify(params),p.get('derivedOnly')==='1').catch(error=>{
        countUnavailable=unavailableAjesCountResult(error);
        if(!countUnavailable)throw error;
        return null;
      }):null;
      // The page header requests the counter independently for this selection.
      // Appending ready cards must not wait for or repeat that optional read.
      const recoverableSelection=params.market==='japan'&&!params.stock&&
        ['drive','powerFrom','powerTo','hideSanctioned','make','model','chassis','yearFrom','yearTo','engineFrom','engineTo',
         'auctionGrade','mileageFrom','mileageTo','salePeriod','frameNumber','lotNumber','bodyType','fuel','transmission','color']
          .some(key=>Boolean(params[key]));
      const readPage=()=>readAjesCatalogPage(params,measure,{includeCount:false,
        ...(recoverableSelection&&Number(params.page||1)===1&&!params.after?{scheduleDriveSummary:true}:{}),
        onFailure:value=>{pipelineFailureDiagnostic=value;}});
      const result=countOnly?countUnavailable??{total:exactAjesCount(summary)??null,countSummary:summary,countIncomplete:exactAjesCount(summary)===undefined,items:[]}
        :await (recoverableSelection?withAjesPageSettings(readPage):readPage());
      projecting=true;
      // A random process-local hint distinguishes a real restart from a slow
      // or refused request. It contains no host, visitor or source identity.
      const instanceHost=globalThis as typeof globalThis&{__acJapanCountInstanceV1?:string};
      const countInstance=countOnly&&recoverableSelection&&!countUnavailable
        ?instanceHost.__acJapanCountInstanceV1??=crypto.randomUUID().replaceAll('-',''):undefined;
      return NextResponse.json({ok:true,...result,...(countOnly?{requestedQueryHash:ajesRequestedCountQueryHash(params)}:{})},{headers:{'Cache-Control':countUnavailable||countOnly&&exactAjesCount(summary)===undefined?'no-store':'private, max-age=15, stale-while-revalidate=30',...(countInstance?{'X-Japan-Count-Instance':countInstance}:{}),'Server-Timing':[`catalog-total;dur=${(performance.now()-started).toFixed(1)}`,...[...phases].map(([phase,ms])=>`${phase};dur=${ms.toFixed(1)}`)].join(', ')}});
    }catch(e){const failure=ajesErrorResponse(e,pipelineFailureDiagnostic??(projecting?createAjesPipelineFailureDiagnostic('projection',e):undefined));return NextResponse.json(failure.body,{status:failure.status,headers:{'Cache-Control':'no-store'}});}
  }
    return null;
  };
  if(!chinaPrepared&&!koreaPrepared&&!uaePrepared&&!europePrepared&&!georgiaPrepared){
    const a=await existingAjesResponse();
    if(a)return a;
  }
  const query: Parameters<typeof searchOffers>[0] = {
    color:p.get("color")||undefined, city: p.get("city") || undefined,
    market: p.get("market") === "any" ? undefined : p.get("market") || undefined,
    make: p.get("make") || p.get("brand") || undefined,
    model: p.get("model") || undefined,
    hasPrice: p.get("hasPrice") || undefined,
    budgetFrom: n(p.get("budgetFrom")),
    budgetTo: n(p.get("budgetTo") || p.get("budget")),
    yearFrom: n(p.get("yearFrom")),
    yearTo: n(p.get("yearTo")),
    mileageFrom: n(p.get("mileageFrom")),
    mileageTo: n(p.get("mileageTo")),
    engineFrom: parseEngineCc(p.get("engineFrom")),
    engineTo: parseEngineCc(p.get("engineTo")),
    powerFrom: n(p.get("powerFrom")),
    powerTo: n(p.get("powerTo")),
    fuel: p.get("fuel") || undefined,
    transmission: p.get("transmission") || undefined,
    drive: p.get("drive") || undefined,
    bodyType: p.get("bodyType") || p.get("body") || undefined,
    auctionGrade: p.get("auctionGrade") || undefined,
    auctionDateFrom: p.get("auctionDateFrom") || undefined,
    auctionDateTo: p.get("auctionDateTo") || undefined,
    sort: p.get("sort") || undefined,
    page: n(p.get("page")),
    pageSize: n(p.get("pageSize")),
  };
  if(georgiaPrepared){
    const page=p.has('page')?Number(p.get('page')):1;
    if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(page*48)||p.get('source')||p.get('stock'))return NextResponse.json({ok:false,reason:'invalid_georgia_query'},{status:400,headers:{'Cache-Control':'no-store'}});
    try{
      const result=(await searchLocalGeorgia({...query,preparedCut:p.get('preparedCut')||undefined},{countOnly:p.get('countOnly')==='1',marketPage:p.get('marketPage')==='1',includeFacets:p.get('includeFacets')==='1',includeRates:p.get('includeRates')==='1'}))!;
      return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items)},{headers:{'Cache-Control':'no-store',
        'x-avtocena-georgia-generation':result.preparedGeorgia.generationId,
        'x-avtocena-georgia-manifest':result.preparedGeorgia.manifestSha256,
        'Server-Timing':`catalog-georgia;dur=${(performance.now()-started).toFixed(1)}`}});
    }catch(error){
      const changed=error instanceof Error&&error.message==='georgia_local_cut_changed';
      return NextResponse.json({ok:false,reason:changed?'prepared_georgia_cut_changed':'prepared_georgia_unavailable'},
        {status:changed?409:503,headers:{'Cache-Control':'no-store'}});
    }
  }
  if(europePrepared){
    const page=p.has('page')?Number(p.get('page')):1;
    if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(page*48)||p.get('source')||p.get('stock'))return NextResponse.json({ok:false,reason:'invalid_europe_query'},{status:400,headers:{'Cache-Control':'no-store'}});
    try{
      const result=(await searchLocalEurope({...query,preparedCut:p.get('preparedCut')||undefined},{countOnly:p.get('countOnly')==='1',marketPage:p.get('marketPage')==='1',includeFacets:p.get('includeFacets')==='1',includeRates:p.get('includeRates')==='1'}))!;
      return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items)},{headers:{'Cache-Control':'no-store',
        'x-avtocena-europe-generation':result.preparedEurope.generationId,
        'x-avtocena-europe-manifest':result.preparedEurope.manifestSha256,
        'Server-Timing':`catalog-europe;dur=${(performance.now()-started).toFixed(1)}`}});
    }catch(error){
      const changed=error instanceof Error&&error.message==='europe_local_cut_changed';
      return NextResponse.json({ok:false,reason:changed?'prepared_europe_cut_changed':'prepared_europe_unavailable'},
        {status:changed?409:503,headers:{'Cache-Control':'no-store'}});
    }
  }
  if(uaePrepared){
    const page=p.has('page')?Number(p.get('page')):1;
    if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(page*48)||p.get('source')||p.get('stock'))return NextResponse.json({ok:false,reason:'invalid_uae_query'},{status:400,headers:{'Cache-Control':'no-store'}});
    try{
      const result=(await searchLocalUae({...query,preparedCut:p.get('preparedCut')||undefined},{countOnly:p.get('countOnly')==='1',marketPage:p.get('marketPage')==='1',includeFacets:p.get('includeFacets')==='1',includeRates:p.get('includeRates')==='1'}))!;
      return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items)},{headers:{'Cache-Control':'no-store',
        'x-avtocena-uae-generation':result.preparedUae.generationId,
        'x-avtocena-uae-manifest':result.preparedUae.manifestSha256,
        'Server-Timing':`catalog-uae;dur=${(performance.now()-started).toFixed(1)}`}});
    }catch(error){
      const changed=error instanceof Error&&error.message==='uae_local_cut_changed';
      return NextResponse.json({ok:false,reason:changed?'prepared_uae_cut_changed':'prepared_uae_unavailable'},
        {status:changed?409:503,headers:{'Cache-Control':'no-store'}});
    }
  }
  if(koreaPrepared){
    const page=p.has('page')?Number(p.get('page')):1;
    if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(page*48)||p.get('source')||p.get('stock'))return NextResponse.json({ok:false,reason:'invalid_korea_query'},{status:400,headers:{'Cache-Control':'no-store'}});
    try{
      const result=(await searchLocalKorea({...query,preparedCut:p.get('preparedCut')||undefined},{countOnly:p.get('countOnly')==='1',marketPage:p.get('marketPage')==='1',includeFacets:p.get('includeFacets')==='1',includeRates:p.get('includeRates')==='1'}))!;
      return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items)},{headers:{'Cache-Control':'no-store',
        'x-avtocena-korea-generation':result.preparedKorea.generationId,
        'x-avtocena-korea-manifest':result.preparedKorea.manifestSha256,
        'Server-Timing':`catalog-korea;dur=${(performance.now()-started).toFixed(1)}`}});
    }catch(error){
      const changed=error instanceof Error&&error.message==='korea_local_cut_changed';
      return NextResponse.json({ok:false,reason:changed?'prepared_korea_cut_changed':'prepared_korea_unavailable'},
        {status:changed?409:503,headers:{'Cache-Control':'no-store'}});
    }
  }
  if(chinaPrepared){
    try{
      const extras=Boolean(p.get('source')||p.get('stock')||p.get('marketPage')==='1'||
        p.get('includeFacets')==='1'||p.get('includeRates')==='1');
      if(preparedChinaIndexedModelOnly()){
        const pinned=hasIndependentChinaHttpFixture()?p.get('preparedCut'):null;
        const current=(cut:{generationId:string})=>!pinned||pinned===cut.generationId;
        const stale=()=>NextResponse.json({ok:false,reason:'prepared_china_cut_changed'},{status:409,headers:{'Cache-Control':'no-store'}});
        const countOnly=p.get('countOnly')==='1';
        const indexed=extras?null:query.city?await readPreparedChinaIndexedCity(query,countOnly):await readPreparedChinaIndexedModel(query,countOnly);
        if(indexed)return current(indexed)?NextResponse.json({ok:true,...indexed,items:await attachCatalogSavedPreviews(indexed.items)},{headers:{'Cache-Control':'no-store'}}):stale();
        if(hasIndependentChinaHttpFixture()){
          const marketPage=p.get('marketPage')==='1',requestedPage=p.has('page')?Number(p.get('page')):1;
          if(marketPage&&(!Number.isSafeInteger(requestedPage)||requestedPage<1||!Number.isSafeInteger(requestedPage*24)))
            return NextResponse.json({ok:false},{status:400});
          const cut=await readPreparedChinaCompatibility(query,{countOnly,marketPage,includeFacets:p.get('includeFacets')==='1',
            unsupported:Boolean(p.get('source')||p.get('stock')||p.get('includeRates')==='1'&&!chinaLocalRuntimeConfigured()),expectedGeneration:pinned});
          if(cut){const rateExtras=p.get('includeRates')==='1'&&chinaLocalRuntimeConfigured()?await localChinaPublicRates():{};return current(cut)?NextResponse.json({ok:true,...cut,...rateExtras,items:await attachCatalogSavedPreviews(cut.items)},{headers:{'Cache-Control':'no-store'}}):stale();}
          if(pinned)return stale();
        }
      }else{
        const prepared=await readPreparedChinaFixtureList(extras||Boolean(query.city));
        if(prepared){
          const result=await projectPreparedChinaFixtureSearch(prepared.rows,query,p.get('countOnly')==='1');
          await prepared.assertCurrent();
          return NextResponse.json({ok:true,generationId:prepared.generationId,...result,items:await attachCatalogSavedPreviews(result.items)},{headers:{'Cache-Control':'no-store'}});
        }
      }
    }catch(error){const stale=error instanceof PreparedChinaCutChanged;return NextResponse.json({ok:false,reason:stale?'prepared_china_cut_changed':'prepared_china_unavailable'},{status:stale?409:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(chinaPrepared){
    const a=await existingAjesResponse();
    if(a)return a;
  }
  if (p.get("marketPage") === "1") {
    const requestedPage = p.has("page") ? Number(p.get("page")) : 1;
    // Page links come from the complete inventory count, which can exceed
    // 10,000 pages. Validate arithmetic instead of imposing an inventory cap.
    if (!PUBLIC_CATALOG_MARKET_SET.has(query.market as CatalogMarket) || !Number.isSafeInteger(requestedPage) || requestedPage < 1 || !Number.isSafeInteger(requestedPage * 24)) return NextResponse.json({ok:false}, {status:400});
    const result = await readCatalogMarketPage(query);
    return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items)}, {headers:{"Cache-Control":"public, max-age=30, s-maxage=30", "Server-Timing":`catalog-page;dur=${(performance.now()-started).toFixed(1)}`}});
  }
  if (p.get("countOnly") === "1") {
    return withChinaAggregateAuthority(query.market,async()=>{
    const local=await countCatalogOffers(query);
    let result=await withAjesCount(omitLegacyChinaAggregate()&&!chinaLocalRuntimeConfigured()?{...local,independentChina:true,countIncomplete:true}:local,query);
    if(!query.market){
      const green=await readGreenCornerSelection({...Object.fromEntries(p),page:"1"},true,1).catch(()=>null);
      const greenTotal=green?.total||0;
      result={...result,total:result.total+greenTotal,countIncomplete:result.countIncomplete||!green||chinaRegcloudRuntimeConfigured()&&!chinaLocalRuntimeConfigured()};
    }
    return NextResponse.json({ok: true, ...result, items: []}, {headers: {"Cache-Control": !query.market&&chinaRegcloudRuntimeConfigured()?"no-store":"public, max-age=30, s-maxage=30", "Server-Timing": `catalog-count;dur=${(performance.now()-started).toFixed(1)}`}});
    });
  }
  const [result, facets, rateExtras] = await Promise.all([
    searchOffers(query),
    p.get("includeFacets") === "1" ? readCatalogFacets(query) : Promise.resolve(undefined),
    p.get("includeRates") === "1" ? loadPublicRateExtras() : Promise.resolve(undefined),
  ]);
  const extras: Record<string, unknown> = {};
  if (facets) extras.facets = facets;
  if (rateExtras) Object.assign(extras, rateExtras);
  const readMs = performance.now() - started;
  // Exclude the local China inventory only while the live supplier is selected.
  // AJES is paginated separately by market; do not invent a combined count.
  const crossMarket=!query.market;
  const [liveChina,liveKorea]=crossMarket ? await Promise.all([usesAjesMarket('china'),usesAjesMarket('korea')]) : [false,false];
  const candidates=crossMarket?result.items.filter(offer=>(!liveKorea||offer.market!=='korea')&&(!liveChina||offer.market!=='china')):result.items;
  const items = await attachCatalogSavedPreviews(await applyActiveBusinessPricingBatch(candidates));
  const pricingMs = performance.now() - started - readMs;
  return NextResponse.json({ ok: true, ...result, ...(crossMarket?{total:null,partial:true,countIncomplete:true}:{}), items, ...extras }, { headers: { "Cache-Control": crossMarket&&chinaRegcloudRuntimeConfigured()?"no-store":"public, max-age=30, s-maxage=30", "Server-Timing": `catalog-read;dur=${readMs.toFixed(1)}, catalog-pricing;dur=${pricingMs.toFixed(1)}` } });
}

