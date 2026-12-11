import {europeLocalRuntimeConfigured,localEuropeFacets} from '@/lib/catalog/europe-local-reader';
import {isCatalogBrandPlaceholder,publicCatalogIdentityFacets} from '@/lib/catalog/brands';
import {georgiaLocalRuntimeConfigured,localGeorgiaFacets} from '@/lib/catalog/georgia-local-reader';
import {greenLocalRuntimeConfigured,localGreenFacets} from '@/lib/catalog/green-local-reader';
import {uaeLocalRuntimeConfigured,localUaeFacets} from '@/lib/catalog/uae-local-reader';
import {koreaLocalRuntimeConfigured,localKoreaFacets} from '@/lib/catalog/korea-local-reader';
import {createModelSuggestionSearch} from "@/lib/catalog/model-suggestion-search";
import {chinaLocalRuntimeConfigured,localChinaFacets} from '@/lib/catalog/china-local-reader';
import {greenCornerFacets} from "@/lib/catalog/green-corner-search";
import {selectedCatalogMarkets} from "@/lib/catalog/market-selection";
import {readGroupedCatalogFacets} from "@/lib/catalog/market-facets";
import { NextResponse } from "next/server";
import {readGreenCorner} from '@/lib/catalog/green-corner';
import { readCatalogFacets, readCatalogModelNames } from "@/lib/catalog/storage";
import { resolveVehicleModelQuery, vehicleKnowledgeFacets } from "@/lib/catalog/vehicle-knowledge";
import { effectiveCatalogEncyclopediaIdentityMode } from "@/lib/catalog/encyclopedia-identity-runtime";
import { resolveConfiguredCatalogSearchParams } from "@/lib/catalog/encyclopedia-identity-query";
import { encyclopediaIdentityFacets, searchEncyclopediaIdentityModels } from "@/lib/catalog/encyclopedia-identity-directory";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ModelSuggestion = { id?: string; make: string; model: string; aliases?: string[] };

function compact(value: unknown) {
  return String(value || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
}

function clean(value: unknown) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function positiveNumber(value: string | null) {
  const number = Number(value || 0);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function mergeSuggestions(primary: ModelSuggestion[], catalog: ModelSuggestion[], query: string, limit: number) {
  const requested = compact(query);
  const merged = new Map<string, ModelSuggestion>();
  for (const item of [...primary, ...catalog]) {
    if(isCatalogBrandPlaceholder(item.make)||isCatalogBrandPlaceholder(item.model))continue;
    const key = `${compact(item.make)}:${compact(item.model)}`;
    if (!key.endsWith(":")) merged.set(key, merged.has(key) ? { ...item, ...merged.get(key) } : item);
  }
  return [...merged.values()]
    .filter((item) => !requested || compact(item.model).includes(requested) || (item.aliases || []).some((alias) => compact(alias).includes(requested)))
    .sort((left, right) => {
      const leftModel = compact(left.model);
      const rightModel = compact(right.model);
      const leftRank = leftModel === requested ? 0 : leftModel.startsWith(requested) ? 1 : 2;
      const rightRank = rightModel === requested ? 0 : rightModel.startsWith(requested) ? 1 : 2;
      return leftRank - rightRank || `${left.make} ${left.model}`.localeCompare(`${right.make} ${right.model}`, "ru");
    })
    .slice(0, limit);
}

function contextualFilters(searchParams: URLSearchParams, make: string, includeModel: boolean) {
  const budgetTo = positiveNumber(searchParams.get("budgetTo")) || positiveNumber(searchParams.get("budget"));
  return {
    color: clean(searchParams.get("color")) || undefined,
    market: clean(searchParams.get("market")) || undefined,
    make: make || undefined,
    model: includeModel ? clean(searchParams.get("model")) || undefined : undefined,
    bodyType: clean(searchParams.get("bodyType")) || undefined,
    transmission: clean(searchParams.get("transmission")) || undefined,
    fuel: clean(searchParams.get("fuel")) || undefined,
    drive: clean(searchParams.get("drive")) || undefined,
    yearFrom: positiveNumber(searchParams.get("yearFrom")),
    yearTo: positiveNumber(searchParams.get("yearTo")),
    budgetFrom: positiveNumber(searchParams.get("budgetFrom")),
    budgetTo,
    mileageFrom: positiveNumber(searchParams.get("mileageFrom")),
    mileageTo: positiveNumber(searchParams.get("mileageTo")),
    engineFrom: positiveNumber(searchParams.get("engineFrom")),
    engineTo: positiveNumber(searchParams.get("engineTo")),
    powerFrom: positiveNumber(searchParams.get("powerFrom")),
    powerTo: positiveNumber(searchParams.get("powerTo")),
  };
}

function hasInventoryContext(filters: Record<string, unknown>) {
  return Object.values(filters).some((value) => value !== undefined && value !== "");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if(georgiaLocalRuntimeConfigured()&&url.searchParams.get('market')==='georgia'&&url.searchParams.get('scope')!=='autocalc'){
    try{
    const scope=url.searchParams.get('scope'),make=clean(url.searchParams.get('make')),query=clean(url.searchParams.get('q'));
    const limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localGeorgiaFacets({...Object.fromEntries(url.searchParams),q:undefined,market:'georgia',make:make||undefined,model:scope==='facets'?url.searchParams.get('model')||undefined:undefined}))!);
    if(scope==='inventory')return NextResponse.json({version:1,models:facets.models.filter((row:any)=>row.make&&row.model).map((row:any)=>[row.make,row.model,[],1]),brands:[]},{headers:{'Cache-Control':'no-store'}});
    if(scope==='facets')return NextResponse.json({facets},{headers:{'Cache-Control':'no-store'}});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))},{headers:{'Cache-Control':'no-store'}});
    const models=mergeSuggestions([],facets.models,query,limit);
    return NextResponse.json({items:models.map(row=>({...row,aliases:[],label:make?row.model:`${row.make} ${row.model}`}))},{headers:{'Cache-Control':'no-store'}});
    }catch{return NextResponse.json({error:'georgia_models_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(greenLocalRuntimeConfigured()&&(url.searchParams.get('market')==='green'||url.searchParams.get('market')==='japan'&&url.searchParams.get('stock')==='green')&&url.searchParams.get('scope')!=='autocalc'){
    const scope=url.searchParams.get('scope'),make=clean(url.searchParams.get('make')),query=clean(url.searchParams.get('q'));
    const limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localGreenFacets({...Object.fromEntries(url.searchParams),q:undefined,market:'green',make:make||undefined,model:scope==='facets'?url.searchParams.get('model')||undefined:undefined}))!);
    if(scope==='inventory')return NextResponse.json({version:1,models:facets.models.filter((row:any)=>row.make&&row.model).map((row:any)=>[row.make,row.model,[],1]),brands:[]},{headers:{'Cache-Control':'no-store'}});
    if(scope==='facets')return NextResponse.json({facets},{headers:{'Cache-Control':'no-store'}});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))},{headers:{'Cache-Control':'no-store'}});
    const models=mergeSuggestions([],facets.models,query,limit);
    return NextResponse.json({items:models.map(row=>({...row,aliases:[],label:make?row.model:`${row.make} ${row.model}`}))},{headers:{'Cache-Control':'no-store'}});
  }
  // Names only from the current published summary, never raw offers or prices.
  // This supplements the build-time dictionary after any market feed refresh.
  if (url.searchParams.get("scope") === "inventory") {
    const make = clean(url.searchParams.get('make')).slice(0, 240);
    const market = clean(url.searchParams.get('market'));
    const rows = market === 'green' ? (await readGreenCorner()).items : await readCatalogModelNames(make, market);
    // Paid-source directories arrive independently in the browser. A slow supplier
    // must not hold back names already available in our published inventory.
    const models = [...new Map(rows.filter(row => !isCatalogBrandPlaceholder(row.make) && !isCatalogBrandPlaceholder(row.model))
      .map(row => [`${compact(row.make)}:${compact(row.model)}`, [row.make, row.model, [], 1]])).values()];
    return NextResponse.json({version: 1, models, brands: []}, {headers: {"Cache-Control": "no-store"}});
  }
  const rawQuery = clean(url.searchParams.get("q"));
  const rawMake = clean(url.searchParams.get("make"));
  if(europeLocalRuntimeConfigured()&&url.searchParams.get('market')==='europe'&&url.searchParams.get('scope')!=='autocalc'){
    const scope=url.searchParams.get('scope'),limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localEuropeFacets({...contextualFilters(url.searchParams,rawMake,scope==='facets'),...(rawQuery?{model:rawQuery}:{})}))!);
    if(scope==='facets')return NextResponse.json({facets});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))});
    return NextResponse.json({items:facets.models.slice(0,limit).map((row:any)=>({...row,aliases:[],label:rawMake?row.model:`${row.make} ${row.model}`}))});
  }
  if(uaeLocalRuntimeConfigured()&&url.searchParams.get('market')==='uae'&&url.searchParams.get('scope')!=='autocalc'){
    const scope=url.searchParams.get('scope'),limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localUaeFacets({...contextualFilters(url.searchParams,rawMake,scope==='facets'),...(rawQuery?{model:rawQuery}:{})}))!);
    if(scope==='facets')return NextResponse.json({facets});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))});
    return NextResponse.json({items:facets.models.slice(0,limit).map((row:any)=>({...row,aliases:[],label:rawMake?row.model:`${row.make} ${row.model}`}))});
  }
  if(koreaLocalRuntimeConfigured()&&url.searchParams.get('market')==='korea'&&url.searchParams.get('scope')!=='autocalc'){
    const scope=url.searchParams.get('scope'),limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localKoreaFacets({...contextualFilters(url.searchParams,rawMake,scope==='facets'),...(rawQuery?{model:rawQuery}:{})}))!);
    if(scope==='facets')return NextResponse.json({facets});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))});
    return NextResponse.json({items:facets.models.slice(0,limit).map((row:any)=>({...row,aliases:[],label:rawMake?row.model:`${row.make} ${row.model}`}))});
  }
  if(chinaLocalRuntimeConfigured()&&url.searchParams.get('market')==='china'&&url.searchParams.get('scope')!=='autocalc'){
    const scope=url.searchParams.get('scope'),limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||30)));
    const facets=publicCatalogIdentityFacets((await localChinaFacets({...contextualFilters(url.searchParams,rawMake,scope==='facets'),...(rawQuery?{model:rawQuery}:{})}))!);
    if(scope==='facets')return NextResponse.json({facets});
    if(scope==='makes')return NextResponse.json({items:facets.makes.slice(0,limit).map((value:string)=>({value,label:value}))});
    return NextResponse.json({items:facets.models.slice(0,limit).map((row:any)=>({...row,aliases:[],label:rawMake?row.model:`${row.make} ${row.model}`}))});
  }
  // Manual calculation searches the same model directory as knowledge suggestions,
  // without inventory/identity-mode restrictions belonging to catalog filtering.
  if (url.searchParams.get("scope") === "autocalc") {
    const [{readDirectoryModels},{matchingKnowledgeModels}]=await Promise.all([
      import("@/lib/catalog/model-directory"),import("@/lib/autocalc/knowledge"),
    ]);
    const directory=await readDirectoryModels();
    let matches=matchingKnowledgeModels(directory,rawQuery.slice(0,180),rawMake.slice(0,80));
    // Discovery suggestions may tolerate spelling errors. Exact technical matching
    // in autocalc/knowledge stays unchanged until the user selects a model.
    if(!matches.length&&rawQuery){
      const search=createModelSuggestionSearch({version:1,brands:[],models:directory.map(item=>[item.make,item.model,item.aliases||[],1])});
      const byName=new Map(directory.map(item=>[`${compact(item.make)}:${compact(item.model)}`,item]));
      matches=search(rawQuery.slice(0,180),rawMake.slice(0,80)).slice(0,6)
        .map(item=>byName.get(`${compact(item.make)}:${compact(item.model)}`)).filter((item):item is typeof directory[number]=>Boolean(item));
    }
    return NextResponse.json({items:matches.map(item=>({id:item.id,make:item.make,model:item.model,aliases:item.aliases||[],label:`${item.make} ${item.model}`}))});
  }
  const mode = await effectiveCatalogEncyclopediaIdentityMode();
  const identitySearch = await resolveConfiguredCatalogSearchParams({ make: rawMake || undefined, model: rawQuery || undefined });
  const query = clean(identitySearch.model || rawQuery);
  const make = clean(identitySearch.make || rawMake);
  const makeValues = [...new Set(make.split(",").map(clean).filter(Boolean))];
  const scope = clean(url.searchParams.get("scope"));
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 30)));
  const facetFilters = await resolveConfiguredCatalogSearchParams(contextualFilters(url.searchParams, make, true));
  const modelFilters = await resolveConfiguredCatalogSearchParams(contextualFilters(url.searchParams, make, false));
  const inventoryContext = hasInventoryContext(modelFilters);

  if (scope === "facets") {
    const facets = publicCatalogIdentityFacets(await selectedFacets(facetFilters));
    return NextResponse.json({ facets });
  }

  if (!query) {
    if (!make) {
      if (scope !== "makes") return NextResponse.json({ items: [] });
      const facets = publicCatalogIdentityFacets(await selectedFacets(facetFilters));
      return NextResponse.json({
        items: facets.makes.slice(0, limit).map((item) => ({ value: item, label: item })),
      });
    }

    const catalog = await selectedFacets(modelFilters);
    const knowledge = inventoryContext
      ? { models: [] as ModelSuggestion[] }
      : mode === "apply"
        ? await encyclopediaIdentityFacets(make)
        : await vehicleKnowledgeFacets(make);
    const models = mergeSuggestions(knowledge.models, catalog.models, "", limit);
    return NextResponse.json({
      items: models.map((item) => ({
        id: item.id,
        make: item.make,
        model: item.model,
        aliases: item.aliases || [],
        label: item.model,
      })),
    });
  }

  const catalogFacets = inventoryContext ? await selectedFacets(modelFilters) : { models: [] as ModelSuggestion[] };
  if (!inventoryContext && mode === "apply") {
    const matches = await searchEncyclopediaIdentityModels(query, make || undefined, limit);
    return NextResponse.json({
      items: matches.map((item) => ({
        id: item.id,
        make: item.make,
        model: item.model,
        aliases: item.aliases || [],
        label: makeValues.length === 1 ? item.model : `${item.make} ${item.model}`,
      })),
    });
  }

  const knowledgeMatches = inventoryContext ? [] : await resolveVehicleModelQuery(query, make || undefined, limit);
  const matches = mergeSuggestions(knowledgeMatches, catalogFacets.models, query, limit);
  return NextResponse.json({
    items: matches.map((item) => ({
      id: item.id,
      make: item.make,
      model: item.model,
      aliases: item.aliases || [],
      label: makeValues.length === 1 ? item.model : `${item.make} ${item.model}`,
    })),
  });
}

async function selectedFacets(params:Parameters<typeof readCatalogFacets>[0]){
 const markets=selectedCatalogMarkets(params?.market);
 return markets.length>1?readGroupedCatalogFacets({...params,market:undefined},markets,async query=>query.market==="green"?greenLocalRuntimeConfigured()?(await localGreenFacets({market:'green'}))!:{...greenCornerFacets((await readGreenCorner()).items),generationId:'green'}:readCatalogFacets(query)):readCatalogFacets(params);
}
