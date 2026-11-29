import {formatCatalogCount} from "@/lib/catalog/count-format";

export type CatalogCountPrecision='exact'|'source-upper-bound'|'source-candidates'|'unknown';
export type CatalogCountSummary={total:number;countIncomplete?:boolean;countPrecision?:CatalogCountPrecision};

export function CatalogCountLabel({total,countIncomplete,countPrecision='exact'}:CatalogCountSummary){
 if(countIncomplete)return <span data-catalog-count-precision="unknown">Общее количество уточняется</span>;
 return <span data-catalog-count-precision={countPrecision}><span className="whitespace-nowrap tabular-nums" data-catalog-result-value>{formatCatalogCount(total)}</span><span className="ac-catalog-count-unit"> авто</span></span>;
}
