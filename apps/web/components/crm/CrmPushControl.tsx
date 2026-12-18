"use client";
import {openAlerts,setOpenAlerts} from "./open-crm-alerts";
import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { requestPushPermission, pushPermissionMessage } from "./push-permission";
export function CrmPushControl({userId,customer=false}: {userId: string;customer?:boolean}) {
  const endpoint=customer?"/api/account/push":"/api/crm/push",scope=customer?"/account":"/",worker=customer?"/account-notifications-sw.js":"/crm-push-sw.js";
  const [active, setActive] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [supported, setSupported] = useState(false);
  const [local,setLocal]=useState(false),[fallback,setFallback]=useState(false);
  useEffect(()=>{
    const sync=()=>setLocal(!customer&&openAlerts(userId));sync();
    window.addEventListener("storage",sync);window.addEventListener("avtocena:window-alerts",sync);
    return()=>{window.removeEventListener("storage",sync);window.removeEventListener("avtocena:window-alerts",sync)};
  },[customer,userId]);
  const preferenceKey=`avtocena_${customer?"customer":"crm"}_push_${userId}`;
  const remember=(value:boolean)=>{try{localStorage.setItem(preferenceKey,value?'1':'0');}catch{}};
  useEffect(() => {
    const supported="serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setSupported(supported); if(!supported)return;
    let mounted=true, syncing=false;
    const sync=async()=>{
      if(syncing)return;syncing=true;
      try {
        let registration=await navigator.serviceWorker.getRegistration(scope);
        if(registration?.scope!==new URL(scope,location.origin).href)registration=undefined;
        let subscription=await registration?.pushManager.getSubscription();
        let desired=!customer&&Boolean(subscription);try{desired=desired||localStorage.getItem(preferenceKey)==='1';}catch{}
        if(!subscription && desired && Notification.permission==='granted') {
          registration=await navigator.serviceWorker.register(worker,{scope});
          await waitForPushWorker(registration);
          const config=await fetch(endpoint,{cache:'no-store'});if(!config.ok)return;
          const {publicKey}=await config.json();
          const bytes=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
          subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
        }
        if(registration?.scope!==new URL(scope,location.origin).href)subscription=null;
        if(mounted&&(!subscription||!desired||Notification.permission!=='granted'))setActive(false);
        if(subscription&&desired&&Notification.permission==='granted'){remember(true);const saved=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(subscription)});if(mounted){setActive(saved.ok);if(saved.ok&&!customer&&openAlerts(userId))setOpenAlerts(userId,false);}}
      }catch{}finally{syncing=false;}
    };
    void sync();window.addEventListener('focus',sync);
    return()=>{mounted=false;window.removeEventListener('focus',sync);};
  },[userId,customer]);
  async function toggle() {
    setBusy(true); setMessage("");setFallback(false);let phase="permission";
    try {
      if (!supported) { setMessage(/iPhone|iPad|iPod/.test(navigator.userAgent) ? "На iPhone добавьте сайт на экран «Домой» и откройте его оттуда. Нужен iOS 16.4 или новее." : "Этот браузер не поддерживает push-уведомления."); return; }
      if (!active) {
        const permission = await requestPushPermission(Notification);
        if (permission !== "granted") { setMessage(pushPermissionMessage(permission)); return; }
      }
      phase="worker";
      const registration = await navigator.serviceWorker.register(worker, {scope});
      await waitForPushWorker(registration);
      phase="read";
      let subscription = await registration.pushManager.getSubscription();
      if (active) {
        if (subscription) {
          const response = await fetch(endpoint, {method: "DELETE", headers: {"content-type": "application/json"}, body: JSON.stringify({endpoint: subscription.endpoint})});
          if (!response.ok) throw Error();
          await subscription.unsubscribe();
        }
        remember(false);setActive(false); return;
      }
      if (!subscription) {
        phase="config";
        const config = await fetch(endpoint, {cache: "no-store"}); if (!config.ok) throw Error();
        const {publicKey} = await config.json();
        const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));
        if(bytes.length!==65||bytes[0]!==4)throw Error();
        phase="subscribe";
        subscription = await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes});
      }
      phase="save";
      const response = await fetch(endpoint, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(subscription)});
      remember(true);setActive(response.ok);
      if (!response.ok) { setMessage("Сервер не подтвердил подписку. Повторим синхронизацию при возвращении на сайт."); return; }
      if(!customer&&openAlerts(userId))setOpenAlerts(userId,false);
      setActive(true); setMessage("Уведомления на этом устройстве включены.");
    } catch(error) {
      if(active)setMessage("Не удалось отключить подписку. Повторите попытку.");
      else if(Notification.permission!=="granted")setMessage(pushPermissionMessage(Notification.permission));
      else if((phase==="subscribe"||phase==="read")&&error instanceof Error&&["AbortError","NotSupportedError"].includes(error.name)){
        setMessage("Разрешение выдано. Служба push в браузере сейчас недоступна.");
        setFallback(!customer);
      }else setMessage(phase==="worker"?"Не удалось запустить службу уведомлений сайта.":phase==="config"?"Не удалось получить ключ уведомлений.":phase==="save"?"Не удалось отправить подписку на сервер.":"Браузер не создал подписку.");
    }
    finally { setBusy(false); }
  }
  return <div className="border-t border-[var(--ac-border)] pt-1">
    <button type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={active} className="flex min-h-11 w-full items-center gap-2 px-2 text-left text-[13px]">{active ? <Bell size={18}/> : <BellOff size={18}/>}<span>{busy ? "Сохраняем…" : active ? "Push на устройстве: включены" : "Включить push на устройстве"}</span></button>
    {!customer&&(fallback||local)&&<button type="button" disabled={busy} aria-pressed={local} className="flex min-h-11 items-center px-2 text-left text-[13px]" onClick={()=>{
      try{setOpenAlerts(userId,!local);setMessage(local?"Уведомления открытой CRM отключены.":"Уведомления включены, пока открыта CRM. После закрытия они не придут.");}
      catch{setMessage("Системное уведомление не удалось создать.")}
    }}>{local?"Отключить уведомления открытой CRM":"Получать уведомления, пока открыта CRM"}</button>}
    {message ? <p role="status" className="px-2 pb-2 text-xs leading-5">{message}</p> : null}
  </div>;
}
export async function unsubscribeStaffPush(userId?:string) {
  if(userId)try{setOpenAlerts(userId,false);localStorage.setItem(`avtocena_crm_push_${userId}`,"0");}catch{}
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) { await fetch("/api/crm/push", {method: "DELETE", headers: {"content-type": "application/json"}, body: JSON.stringify({endpoint: subscription.endpoint})}); await subscription.unsubscribe(); }
    const notices = await registration?.getNotifications(); notices?.forEach(notice => notice.close());
    if ("clearAppBadge" in navigator) await (navigator as any).clearAppBadge();
  } catch {}
}

async function waitForPushWorker(registration:ServiceWorkerRegistration){if(registration.active)return;const worker=registration.installing||registration.waiting;if(!worker)throw Error();await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{worker.removeEventListener('statechange',change);reject(Error());},15000);function change(){if(worker!.state==='activated'||worker!.state==='redundant'){clearTimeout(timer);worker!.removeEventListener('statechange',change);worker!.state==='activated'?resolve():reject(Error());}}worker.addEventListener('statechange',change);change();});}
export async function unsubscribeCustomerPush(userId:string){try{localStorage.setItem(`avtocena_customer_push_${userId}`,'0');const registration=await navigator.serviceWorker.getRegistration('/account');if(registration?.scope!==new URL('/account',location.origin).href)return;const subscription=await registration.pushManager.getSubscription();if(subscription){await fetch('/api/account/push',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:subscription.endpoint})});await subscription.unsubscribe();}(await registration.getNotifications()).forEach(n=>n.close());}catch{}}

