import {aleadoPublished,aleadoDirectory} from '@/lib/catalog/aleado-local';
import {NextResponse} from 'next/server';
import {readAjesChassis} from '@/lib/catalog/ajes-catalog';
import {AjesUnavailable} from '@/lib/catalog/ajes-client';
import {AjesInputError,ajesQuery} from '@/lib/catalog/ajes-query';
import {ajesPublicFailureReason,publicAjesReadReceipt} from '@/lib/catalog/ajes-read-receipt';

export const dynamic='force-dynamic';
export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 if(params.get('market')!=='japan'||params.get('stock')==='green')return NextResponse.json({error:'invalid_market'},{status:400,headers:{'Cache-Control':'no-store'}});
 const make=params.get('make')||'',model=params.get('model')||'';
 try{
  // Validate the mandatory bounded selection before credentials, source names,
  // quota or cache access. Caller-provided SQL/projection/table is never used.
  ajesQuery({table:'stats',aggregate:'chassis',make,model});
  const result=aleadoPublished()?aleadoDirectory(params,'chassis'):await readAjesChassis({market:'japan',make,model});
  return NextResponse.json({version:1,...result},{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const reason=error instanceof AjesUnavailable?ajesPublicFailureReason(error.reason):error instanceof AjesInputError?'invalid_query':'operation_failed';
  const sourceReceipt=error instanceof AjesUnavailable?publicAjesReadReceipt((error as any).sourceReceipt):undefined;
  return NextResponse.json({error:'directory_unavailable',reason,...(sourceReceipt?{sourceReceipt}:{})},{status:error instanceof AjesInputError?400:503,headers:{'Cache-Control':'no-store'}});
 }
}
