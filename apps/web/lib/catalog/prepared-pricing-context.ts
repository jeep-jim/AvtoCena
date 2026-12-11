import {importCatalogFxBatch,withCatalogFxBatch,type CatalogFxBatch} from './rates';

type Context={fx:CatalogFxBatch;manifest:{generationId:string;pricingReceiptSha256:string};assertCurrent:()=>void};
const contexts:WeakMap<object,Context>=(globalThis as any)[Symbol.for('avtocena.prepared-pricing-context.v1')] ||= new WeakMap();

/** Only local readers call this after independently verifying the accepted
 * manifest, receipt bytes, and offer membership. Serialized markers have no authority. */
export function registerPreparedPricingContext(offer:object,context:Context){contexts.set(offer,context);}
export function preparedPricingContext(offer:object){
 const context=contexts.get(offer);if(!context)return null;
 context.assertCurrent();return context;
}
export async function withPreparedPricingContext<T>(offer:object,work:()=>Promise<T>):Promise<T>{
 const context=preparedPricingContext(offer);if(!context)throw Error('management_prepared_context_missing');
 const batch=importCatalogFxBatch(context.fx,context.manifest.pricingReceiptSha256);
 const value=await withCatalogFxBatch(batch,work);context.assertCurrent();return value;
}
