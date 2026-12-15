import {read,resolvePreview} from './preview';
import {readDealerSelection} from '@/lib/dealers/selection-share-server';
import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {ShortShareRedirect} from '@/components/catalog/ShortShareRedirect';
export const dynamic='force-dynamic';
type Props={params:Promise<{token:string}>;searchParams:Promise<{open?:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {token}=await params,record=await read(token);
 if(!record)return {title:'Ссылка не найдена',robots:{index:false,follow:false}};
 return (await resolvePreview(token,record))?.metadata??{title:'Подборка недоступна',robots:{index:false,follow:false}};
}
export default async function ShortSharePage({params,searchParams}:Props){
 const {token}=await params,record=await read(token);if(!record)notFound();
 const selection=record.version===2?await readDealerSelection(record):null;if(record.version===2&&!selection)notFound();
 return <ShortShareRedirect selection={record.version===2} path={selection?.path||record.path} token={token} mini={record.mini} web={(await searchParams).open==='web'}/>;
}
