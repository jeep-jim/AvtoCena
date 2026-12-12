import {readAwdUpdate} from '@/lib/catalog/japan-awd-delivery';
export const dynamic='force-dynamic';

// Deliberately has no access to the supplier, settings, or LIST endpoints.
export function GET(request:Request){
 const ticket=new URL(request.url).searchParams.get('ticket')??'';
 const update=readAwdUpdate(ticket);
 const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'};
 if(!update)return new Response(null,{status:update===undefined?202:404,headers});
 return Response.json({ticket,update},{headers});
}
