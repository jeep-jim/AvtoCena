import {attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import {readGreenCornerSelection} from '@/lib/catalog/green-corner';
import {withAjesCount} from '@/lib/catalog/ajes-catalog';
import { NextResponse } from "next/server";
import { applyActiveBusinessPricingBatch } from "@/lib/catalog/live-business-pricing";
import { readHomeCatalogSnapshot, searchOffers } from "@/lib/catalog/storage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const started = performance.now();
  try {
    const result = await readHomeCatalogSnapshot(10);
    let rows = [...(result.items || [])] as any[];
    const missingMarkets = Object.entries(result.marketCounts || {})
      .filter(([market, count]) => (market!=="china"||!result.independentChina) && Number(count || 0) > 0 && !rows.some((row) => String(row?.market || "") === market))
      .map(([market]) => market);
    if (missingMarkets.length) {
      const recovered = await Promise.all(missingMarkets.map(async (market) => {
        try {
          const result = await searchOffers({ market: market as any, page: 1, pageSize: 10, sort: "updatedAt" });
          return result.items || [];
        } catch (error) {
          console.error("catalog_home_market_recovery_failed", market, error);
          return [];
        }
      }));
      const seen = new Set(rows.map((row) => String(row?.id || "")));
      for (const row of recovered.flat()) {
        const id = String((row as any)?.id || "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        rows.push(row as any);
      }
    }
    const readMs = performance.now() - started;
    const [combined,green] = await Promise.all([withAjesCount({...result,items:rows}),readGreenCornerSelection({},true,1).catch(()=>null)]);
    let items, pricingIncomplete=false;
    if(!result.independentChina)items=await applyActiveBusinessPricingBatch(combined.items);
    else{
      try{
        const priced=await applyActiveBusinessPricingBatch(combined.items.filter(item=>!item.preparedChinaSelection));
        const byId=new Map(priced.map(item=>[item.id,item]));
        items=combined.items.map(item=>item.preparedChinaSelection?item:byId.get(item.id)??item);
      }catch{
        // Same audited-quote fallback as the initial homepage. Keep the exact
        // returned records, including any unpriced manual edit; invent no price.
        items=combined.items;pricingIncomplete=true;
        console.error('catalog_home_retained_pricing_unavailable');
      }
    }
    items=await attachCatalogSavedPreviews(items);
    const pricingMs = performance.now() - started - readMs;
    return NextResponse.json({ ...combined, total:combined.total+(green?.total||0),countIncomplete:combined.countIncomplete||!green||pricingIncomplete,
      ...(pricingIncomplete?{pricingUnavailableMarkets:[...new Set(combined.items.filter(item=>!item.preparedChinaSelection).map(item=>item.market))]}:{}),items }, {
      headers: { "Cache-Control": "no-store, max-age=0", "Server-Timing": `catalog-read;dur=${readMs.toFixed(1)}, catalog-pricing;dur=${pricingMs.toFixed(1)}` },
    });
  } catch (error) {
    console.error("catalog_home_api_failed", error);
    return NextResponse.json({ error: "catalog_home_failed", items: [], marketCounts: {}, total: 0 }, { status: 500 });
  }
}
