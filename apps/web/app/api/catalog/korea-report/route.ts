import {NextResponse} from 'next/server';
import {getJsonStorage} from '@/lib/data';
import {currentCollectionControls} from '@/lib/catalog/collection-controls';
import {catalogGenerationId,getOfferFromCurrentShard} from '@/lib/catalog/storage';
import {resolvePreparedKoreaReportContext} from '@/lib/catalog/korea-local-reader';
import {createPaidKoreaReportReader,PaidKoreaReportUnavailable,type PaidKoreaReportKind} from './paid-report-reader';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const dependencies={
 readJson:(key:string,fallback:null)=>getJsonStorage().readJson(key,fallback),
 readOffer:getOfferFromCurrentShard,
 readGeneration:catalogGenerationId,
 readControls:currentCollectionControls,
};
const responseHeaders = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request: Request) {
 const params=new URL(request.url).searchParams;
 if([...params.keys()].some(key=>!['id','lot','kind','preparedCut'].includes(key))
   ||['id','lot','kind'].some(key=>params.getAll(key).length!==1)
   ||params.getAll('preparedCut').length>1)return NextResponse.json({error:'invalid_request'},{status:400,headers:responseHeaders});
 // AJ Korea remains retired. This endpoint serves only saved Auto API reports.
 if(/^ajes-korea-/.test(params.get('id')||''))return NextResponse.json({error:'source_retired'},{status:410,headers:responseHeaders});
 try {
  let binding:{generationId:string;manifestSha256:string}|undefined;
  const readPaidReport=createPaidKoreaReportReader({...dependencies,resolveContext:async input=>{
   const context=await resolvePreparedKoreaReportContext(input);
   if(context){
    if(!/^gen_korea_[1-9]\d*_[1-9]\d*$/.test(context.generationId||'')||!/^[a-f0-9]{64}$/.test(context.manifestSha256||''))throw new PaidKoreaReportUnavailable('snapshot_invalid');
    binding={generationId:context.generationId!,manifestSha256:context.manifestSha256!};
   }
   return context;
  }});
  const report=await readPaidReport({offerId:params.get('id')||'',lot:params.get('lot')||'',kind:params.get('kind') as PaidKoreaReportKind,preparedCut:params.get('preparedCut')??undefined});
  return NextResponse.json(report,{headers:{...responseHeaders,...(binding?{
   'x-avtocena-korea-generation':binding.generationId,'x-avtocena-korea-manifest':binding.manifestSha256,
  }:{})}});
 } catch(error) {
  const status=error instanceof PaidKoreaReportUnavailable
   ? error.reason==='input'?400:error.reason==='not_found'?404:503 : 503;
  return NextResponse.json({error:status===400?'invalid_request':status===404?'report_missing':'report_unavailable'},{status,headers:responseHeaders});
 }
}
