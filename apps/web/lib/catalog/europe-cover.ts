// Mobile.de dealer posters observed on the European catalogue, 19 Dec 2026.
// Match the media object independently of the requested rendition, never a vehicle ID.
const dealerArtwork=new Set([
 'cda45fb3-52a7-4c27-b347-a2fb37905066', // dealership panorama
 '896df30d-592b-45ce-baab-40452ce61b8c', // Bilder folgen in Kürze
 '76739da8-a3ca-4f18-ad8c-3654e2a8ece9', // Autohaus Lübbe
 '3ed6de7c-85d6-4ad8-86c1-3cf164120f92', // Fahrzeug in Kürze verfügbar
 '63e53441-6755-4461-b4da-49cb77870013', // Fahrzeug im Vorlauf
]);

export function europeMediaKey(raw:unknown):string {
 if(typeof raw!=='string'||!raw.trim())return '';
 try{
  const u=new URL(raw);
  if(u.hostname!=='img.classistatic.de')return '';
  return u.pathname.match(/^\/api\/v1\/mo-prod\/images\/[a-f0-9]{2}\/([a-f0-9-]{36})$/i)?.[1]?.toLowerCase()||'';
 }catch{return '';}
}
export function europeCoverAllowed(raw:unknown,shared?:Set<string>){
 if(typeof raw!=='string'||!raw.trim())return false;
 const key=europeMediaKey(raw);
 if(key)return !dealerArtwork.has(key)&&!shared?.has(key);
 return !/(?:^|[\/_.-])(?:banner|placeholder|no[-_]?image|bilder[-_]?folgen|coming[-_]?soon|fahrzeug[-_]?im[-_]?vorlauf)(?:[\/_.?-]|$)/i.test(raw);
}
export function sharedEuropeArtwork(items:ReadonlyArray<{id:string;projection:any}>){
 const first=new Map<string,string>(),shared=new Set<string>();
 for(const {id,projection} of items){
  const key=europeMediaKey(projection?.cardImageUrl);
  if(!key)continue;
  if(first.has(key)&&first.get(key)!==id)shared.add(key);
  first.set(key,id);
 }
 return shared;
}
export function europeGalleryCover(images:unknown,shared?:Set<string>):string{
 if(!Array.isArray(images))return '';
 for(const image of images){
  const url=typeof image==='string'?image:image?.url;
  if(europeCoverAllowed(url,shared)&&europeMediaKey(url)&&url.startsWith('https://img.classistatic.de/'))return url;
 }
 return '';
}
export function europeCoverRetry(src:string){
 if(!europeMediaKey(src)||!src.startsWith('https://img.classistatic.de/'))return '';
 const url=new URL(src);
 if(url.search!=='?rule=mo-1024.jpg')return '';
 url.search='?rule=mo-640.jpg';
 return url.href;
}
