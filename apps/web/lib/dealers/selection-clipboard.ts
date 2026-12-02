/** A user-command fallback for embedded browsers without Async Clipboard support.
 * The browser still decides whether copying is permitted. False/throw is failure. */
export function copySelectionTextSynchronously(text:string):boolean{
 if(typeof document==='undefined'||!document.body||typeof document.execCommand!=='function')return false;
 const previous=document.activeElement as HTMLElement|null;
 const selection=document.getSelection?.();
 const ranges:Range[]=[];
 if(selection)for(let index=0;index<selection.rangeCount;index++)ranges.push(selection.getRangeAt(index).cloneRange());
 const control=previous as HTMLInputElement|HTMLTextAreaElement|null;
 const controlSelection=control&&typeof control.selectionStart==='number'&&typeof control.selectionEnd==='number'
  ?{start:control.selectionStart,end:control.selectionEnd,direction:control.selectionDirection}:null;
 const field=document.createElement('textarea');
 field.value=text;field.readOnly=true;field.tabIndex=-1;
 field.setAttribute('aria-hidden','true');field.setAttribute('data-selection-copy','');
 field.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none';
 document.body.appendChild(field);
 try{
  field.focus({preventScroll:true});field.select();field.setSelectionRange(0,text.length);
  return document.execCommand('copy')===true;
 }catch{return false;}
 finally{
  field.remove();
  if(previous?.isConnected)try{previous.focus({preventScroll:true});}catch{}
  if(selection)try{selection.removeAllRanges();for(const range of ranges)selection.addRange(range);}catch{}
  if(previous?.isConnected&&controlSelection)try{control!.setSelectionRange(controlSelection.start,controlSelection.end,controlSelection.direction??undefined);}catch{}
 }
}

export async function copySelectionText(text:string,{synchronousFirst=false,isCurrent=()=>true}:{synchronousFirst?:boolean;isCurrent?:()=>boolean}={}):Promise<boolean>{
 if(!isCurrent())return false;
 // A prepared selection can use the original trusted button click before any await.
 if(synchronousFirst&&copySelectionTextSynchronously(text))return true;
 try{
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return true;}
 }catch{}
 // An async rejection must not copy an obsolete selection through the fallback.
 return isCurrent()&&!synchronousFirst&&copySelectionTextSynchronously(text);
}
