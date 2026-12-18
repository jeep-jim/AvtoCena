const key=(id:string)=>'avtocena_crm_window_alerts_'+id;
export function openAlerts(id:string){
  try{return Notification.permission==='granted'&&localStorage.getItem(key(id))==='1'}catch{return false}
}
export function setOpenAlerts(id:string,on:boolean){
  if(on){
    if(Notification.permission!=='granted')throw Error('permission');
    const test=new Notification('АвтоЦена',{body:'Уведомления работают, пока открыта CRM.',tag:'crm-local-test'});
    setTimeout(()=>test.close(),5000);
  }
  if(on)localStorage.setItem(key(id),'1');else localStorage.removeItem(key(id));
  window.dispatchEvent(new Event('avtocena:window-alerts'));
}
export function showOpenAlert(id:string,events:string[],focus:()=>void){
  if(!events.length||!openAlerts(id))return;
  const ledger=key(id)+'_seen';
  try{
    const previous=JSON.parse(localStorage.getItem(ledger)||'[]');
    const seen=new Set<string>(Array.isArray(previous)?previous:[]);
    if(events.every(e=>seen.has(e)))return;
    const notice=new Notification('АвтоЦена',{body:'В CRM есть новые уведомления',tag:'avtocena-crm-local',silent:true});
    notice.onclick=()=>{notice.close();if(openAlerts(id)){window.focus();focus()}};
    localStorage.setItem(ledger,JSON.stringify([...seen,...events.filter(e=>!seen.has(e))].slice(-500)));
  }catch{}
}
