import {read,resolvePreview} from '../../(public)/s/[token]/preview';
import {previewResponse} from './response';

export const dynamic='force-dynamic';

export async function GET(_:Request,{params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  const record=await read(token);
  return previewResponse(record ? await resolvePreview(token,record) : null);
}
