// Preserve the reading position while a filter or category response is pending.
let pending:{dealer:boolean;target:string;from:string;y:number;anchorTop:number|null;dispose:()=>void}|null=null;
function key(value:string){const u=new URL(value,location.origin);u.searchParams.sort();return u.pathname+u.search;}
function position(){return document.body.style.position==='fixed'?Math.max(0,-parseFloat(document.body.style.top)||0):window.scrollY;}
/** The dealer's desktop grid uses display:contents for #catalog. Its zero rect
 * is not a document position; measure an actual rendered catalog child. */
export function catalogScrollTarget(root:ParentNode=document):HTMLElement|null{
 if(typeof window!=='undefined'&&window.matchMedia?.('(min-width:1024px)').matches){
  const heading=root.querySelector<HTMLElement>('.dealer-shared-catalog .ac-dealer-catalog-title-line');
  if(heading&&heading.getBoundingClientRect().height)return heading;
 }
 const catalog=root.querySelector<HTMLElement>('#catalog');
 if(!catalog)return null;
 if(catalog.getClientRects().length)return catalog;
 return Array.from(catalog.querySelectorAll<HTMLElement>('.ac-catalog-heading,.ac-catalog-results'))
  .find(node=>node.getClientRects().length>0)??null;
}
let lockedAnchor:{top:number|null}|null=null;
/** Fixed-body mobile sheets change layout geometry. Retain the document anchor
 * measured before locking, not the sheet's temporary bounding rectangle. */
export function lockFilterScrollAnchor(){
 const previous=lockedAnchor;const entry={top:catalogTop()};lockedAnchor=entry;
 return ()=>{if(lockedAnchor===entry)lockedAnchor=previous;};
}
function catalogTop(){if(document.body.style.position==='fixed'&&lockedAnchor)return lockedAnchor.top;const node=catalogScrollTarget();return node?node.getBoundingClientRect().top+position():null;}
export function rememberFilterScroll(href:string){
 pending?.dispose();
 const dealer=window.matchMedia?.('(min-width:1024px)').matches&&!!document.querySelector('.dealer-shared-catalog');
 const entry={dealer,target:key(href),from:key(location.href),y:position(),anchorTop:catalogTop(),dispose:()=>{}};
 const track=()=>{if(!dealer&&document.body.style.position!=='fixed'&&entry.from!==entry.target&&key(location.href)===entry.from)entry.y=window.scrollY;};
 const timer=window.setTimeout(()=>entry.dispose(),60000);
 entry.dispose=()=>{window.clearTimeout(timer);window.removeEventListener('scroll',track);if(pending===entry)pending=null;};
 pending=entry;window.addEventListener('scroll',track,{passive:true});
 window.dispatchEvent(new CustomEvent('avtocena:catalog-navigation',{detail:{href}}));
}
export function restoreFilterScroll(){
 const entry=pending;if(!entry||key(location.href)!==entry.target)return;
 // Run in layout effect, before paint. The sheet restores its captured position.
 if(document.body.style.position==='fixed')return;
 const top=catalogTop();
 const delta=top!==null&&entry.anchorTop!==null?top-entry.anchorTop:0;
 const wanted=entry.y+delta;
 if(entry.dealer){
  const align=()=>{
   if(key(location.href)!==entry.target)return;
   const heading=catalogTop();
   if(heading===null)return;
   const offset=heading-wanted;
   const visible=offset>=96&&offset<=window.innerHeight-230;
   window.scrollTo({top:Math.max(0,visible?wanted:heading-106),behavior:'instant'});
  };
  align();
  // A Next navigation can reset the viewport after layout effects.
  // Re-check after paint unless the user has already taken over.
  let interrupted=false;
  const interrupt=()=>{interrupted=true;};
  const events=['wheel','touchstart','pointerdown','keydown'];
  for(const event of events)window.addEventListener(event,interrupt,{passive:true});
  const settle=()=>{
   if(!interrupted&&!pending&&document.body.style.position!=='fixed')align();
  };
  requestAnimationFrame(()=>requestAnimationFrame(settle));
  window.setTimeout(()=>{
   for(const event of events)window.removeEventListener(event,interrupt);
   settle();
  },350);
 }else window.scrollTo({top:Math.max(0,wanted),behavior:'instant'});
 entry.dispose();
}
