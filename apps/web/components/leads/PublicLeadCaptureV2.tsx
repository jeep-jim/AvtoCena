"use client";
import {readSelectedCity} from "../../lib/location/selected-city";
import {favoriteDealer} from "@/lib/dealers/favorite-dealer";
import {LEAD_CONSENT_VERSION} from "@/lib/privacy-documents";
import {ConsentLinks,ConsentMark} from "@/components/legal/ConsentCheckbox";
import {offerRouteId} from "@/lib/catalog/offer-url";
import { LeadCityField } from "./LeadCityField";
import { isElectrifiedPrice } from "@/lib/catalog/electrified-price";
import {leadFetch} from "@/lib/lead-submit-client";

import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {PhoneInput} from "./PhoneInput";
import {normalizeRuPhone} from "@/lib/ru-phone";
import {ShareLinkButton} from "@/components/catalog/ShareLinkButton";

type FavoriteLeadItem = {
  fuel?:string; powertrainKind?:string;
  id: string;
  dealerId?: string; dealerName?: string;
  title?: string;
  totalRub?: number | null;
  price?: number | null;
  imageUrl?: string;
  year?: number;
  marketLabel?: string;
  href?: string;
};

type HostKind = "home" | "brand" | "offer";
type LeadRequest =
  | { mode: "generic"; source: string; car?: string; comment?: string; dealerId?:string }
  | { mode: "offer"; source: string; offerId: string; car?: string }
  | { mode: "favorites"; source: string };

type Suggestion = { id?: string; make?: string; model?: string; label?: string };
type ContactPreference = "call" | "message";
type MessengerKind = "telegram" | "max";
type LeadFormState = { city: string; name: string; phone: string; car: string; budget: string; comment: string };

const FAVORITES_KEY = "avtocena_favorites";
const CONSENT_VERSION = LEAD_CONSENT_VERSION;
const MOSCOW_HOURS = "06:00–15:00 МСК";

function cleanText(value: unknown) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function newUuid() {
  try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
}

function threadToken() {
  const key = "avtocena_lead_thread_v1";
  try {
    let token = localStorage.getItem(key);
    if (!token) { token = crypto.randomUUID(); localStorage.setItem(key, token); }
    return token;
  } catch { return ""; }
}

function readFavorites(): FavoriteLeadItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === "object" && cleanText(item.id)) : [];
  } catch {
    return [];
  }
}

function initialCity() {
  try {
    const query = new URLSearchParams(window.location.search).get("city");
    if (cleanText(query)) return cleanText(query);
    return readSelectedCity();
  } catch { /* storage may be unavailable */ }
  return "";
}

function formatRub(value: number) {
  return `${new Intl.NumberFormat("ru-RU").format(Math.round(value))} ₽`;
}

function formatBudgetInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  return digits ? new Intl.NumberFormat("ru-RU").format(Number(digits)) : "";
}

function operationIdFor(request: LeadRequest, selectedIds: string[], dealerId="") {
  const scope = request.mode === "offer" ? (dealerId ? dealerId+"_"+request.offerId : request.offerId) : request.mode === "favorites" ? selectedIds.slice().sort().join("_") || "none" : request.source;
  const key = `avtocena_lead_operation_${request.mode}_${scope}`.slice(0, 220);
  try {
    let value = window.sessionStorage.getItem(key);
    if (!value) { value = newUuid(); window.sessionStorage.setItem(key, value); }
    return { key, value };
  } catch {
    return { key: "", value: newUuid() };
  }
}

function clearOperationId(key: string) {
  if (!key) return;
  try { window.sessionStorage.removeItem(key); } catch { /* ignore */ }
}

export function GenericLeadBanner({ kind, onOpen }: { kind: HostKind; onOpen?: () => void }) {
  const headline = kind === "brand" ? "Не нашли нужную комплектацию?" : "Не нашли нужный автомобиль?";
  return (
    <section className="ac-lead-capture-banner mt-8 grid gap-4 rounded-[1.7rem] bg-[var(--ac-surface)] p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-6">
      <div className="min-w-0">
        <div className="text-xs font-black normal-case tracking-normal text-red-500">Подберём вручную</div>
        <h2 className="mt-1.5 text-2xl font-black tracking-[-.025em] text-[var(--ac-text)] md:text-3xl">{headline}</h2>
        <p className="mt-2 max-w-4xl text-sm font-medium leading-6 text-[var(--ac-muted)] md:text-base">На сайте показана только часть доступных вариантов. Оставьте заявку — подберём и рассчитаем автомобиль под ваш запрос, даже если его сейчас нет в каталоге.</p>
      </div>
      <div className="ac-lead-banner-action grid min-w-0 grid-cols-[58px_minmax(0,1fr)] items-end gap-2.5 md:grid-cols-[64px_190px] md:gap-3">
        <img src="/avatars/manager-red.webp" alt="" className="ac-lead-banner-manager h-[62px] w-[58px] self-end object-contain object-bottom md:h-[72px] md:w-16" />
        <button type="button" data-home-lead={kind === "home" ? "home_lead_banner" : undefined} onClick={onOpen} className="avto-button ac-colored-button min-h-[52px] min-w-0 rounded-2xl px-4 py-3.5 text-sm font-black md:text-base">Оставить запрос</button>
      </div>
    </section>
  );
}

function FavoriteSelector({ items, selectedIds, onToggle }: { items: FavoriteLeadItem[]; selectedIds: string[]; onToggle: (id: string) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div><div className="text-[11px] font-black normal-case tracking-normal text-[var(--ac-muted)]">Автомобили</div><p className="mt-1 text-sm font-bold text-[var(--ac-text)]">Выберите до 5 вариантов из Избранного</p></div>
        <span className="rounded-full bg-[var(--ac-surface-2)] px-3 py-1.5 text-xs font-black text-[var(--ac-muted)]">{selectedIds.length}/5</span>
      </div>
      <div className="ac-lead-favorites-list mt-3 grid max-h-64 gap-2 overflow-y-auto pr-1">
        {items.map((item) => {
          const selected = selectedIds.includes(item.id);
          const disabled = !selected && selectedIds.length >= 5;
          const price = Number(item.totalRub ?? item.price ?? 0);
          return <button key={item.id} type="button" disabled={disabled} onClick={() => onToggle(item.id)} className={`grid grid-cols-[54px_minmax(0,1fr)_26px] items-center gap-3 rounded-2xl p-2.5 text-left transition ${selected ? "bg-red-500/10" : "bg-[var(--ac-surface-2)]"} disabled:opacity-45`} aria-pressed={selected}>
            <div className="h-[54px] w-[54px] overflow-hidden rounded-xl bg-[var(--ac-surface-3)]">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : null}</div>
            <div className="min-w-0"><div className="truncate text-sm font-black text-[var(--ac-text)]">{cleanText(item.title) || "Автомобиль"}</div><div className="mt-1 flex flex-wrap gap-x-2 text-xs font-bold text-[var(--ac-muted)]">{item.year ? <span>{item.year}</span> : null}{price > 0 ? <span className={isElectrifiedPrice(item) ? "ac-price ac-price--electrified" : undefined}>{formatRub(price)}</span> : null}</div></div>
            <span className={`flex h-6 w-6 items-center justify-center rounded-lg border text-xs font-black ${selected ? "border-red-500 bg-red-500 text-white" : "border-[var(--ac-border)] text-transparent"}`}>✓</span>
          </button>;
        })}
      </div>
    </div>
  );
}

function FieldLabel({ children, required = false }: { children: ReactNode; required?: boolean }) {
  return <span className="mb-1.5 block text-[11px] font-black normal-case tracking-normal text-[var(--ac-muted)]">{children}{required ? <span className="ac-lead-required" aria-label="обязательное поле"> *</span> : null}</span>;
}

function ContactChoice({ value, onChange }: { value: ContactPreference; onChange: (value: ContactPreference) => void }) {
  return <div className="rounded-2xl bg-[var(--ac-surface-2)] p-2"><div className="grid grid-cols-2 gap-2">
    <button type="button" onClick={() => onChange("call")} className={`min-h-11 rounded-xl px-3 text-sm font-black ${value === "call" ? "ac-colored-button bg-red-500" : "text-[var(--ac-muted)]"}`}>Позвонить</button>
    <button type="button" onClick={() => onChange("message")} className={`min-h-11 rounded-xl px-3 text-sm font-black ${value === "message" ? "ac-colored-button bg-red-500" : "text-[var(--ac-muted)]"}`}>Написать мне</button>
  </div></div>;
}

function MessengerFields({ messenger, setMessenger, contact, setContact, kind, setKind }: { messenger: MessengerKind; setMessenger: (value: MessengerKind) => void; contact: string; setContact: (value: string) => void; kind: "phone" | "username"; setKind: (value: "phone" | "username") => void }) {
  return <div className="grid gap-3">
    <div><FieldLabel>Мессенджер</FieldLabel><div className="grid h-[52px] grid-cols-2 gap-1 rounded-2xl bg-[var(--ac-surface-2)] p-1">
      <button type="button" onClick={() => setMessenger("telegram")} className={`rounded-xl text-sm font-black ${messenger === "telegram" ? "ac-colored-button bg-[#229ED9]" : "text-[var(--ac-muted)]"}`}>Telegram</button>
      <button type="button" onClick={() => setMessenger("max")} className={`rounded-xl text-sm font-black ${messenger === "max" ? "ac-colored-button bg-[#7B61FF]" : "text-[var(--ac-muted)]"}`}>MAX</button>
    </div></div>
    <fieldset><legend className="mb-2 text-sm font-bold">Как вас найти?</legend><div className="flex flex-wrap gap-5">{(["phone", "username"] as const).map(value => <label key={value} className="flex items-center gap-2 text-sm font-bold"><input type="radio" name="messenger-contact-kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="h-4 w-4 accent-red-500" />{value === "phone" ? "Телефон" : "Никнейм"}</label>)}</div></fieldset>
    <label className="block"><FieldLabel required>{kind === "phone" ? "Телефон аккаунта" : "Никнейм"}</FieldLabel>{kind === "phone" ? <PhoneInput value={contact} onChange={setContact} /> : <input value={contact} onChange={event => setContact(event.target.value)} placeholder="@username" autoComplete="off" className="soft-input h-[52px] w-full rounded-2xl bg-[var(--ac-surface-2)] px-4 outline-none" />}</label>
    <p className="text-xs leading-relaxed text-[var(--ac-muted)]">{kind === "phone" ? "Укажите номер, к которому привязан аккаунт. Разрешите находить вас по номеру в настройках мессенджера." : "Укажите свой никнейм в выбранном мессенджере. Если не знаете его, выберите телефон."}</p>
    {kind === "phone" ? <p className="ac-messenger-callback rounded-xl px-4 py-3 text-sm font-bold leading-relaxed"><span aria-hidden="true">☝</span> Если не сможем найти вас в мессенджере по указанному номеру, перезвоним на этот номер.</p> : null}
  </div>;
}

export function LeadDialog({ request, favorites, onClose, preview=false, portalDocument }: { request: LeadRequest; favorites: FavoriteLeadItem[]; onClose: () => void; preview?:boolean; portalDocument?:Document }) {
  const ownerDocument=portalDocument||document;
  const panelRef = useRef<HTMLElement>(null);
  const [form, setForm] = useState<LeadFormState>(() => ({ city: (()=>{if(request.mode==="offer"){try{const data=JSON.parse(ownerDocument.querySelector<HTMLElement>("main[data-offer-preview]")?.dataset.offerPreview||"null");if(data?.id===request.offerId&&typeof data.deliveryCity==="string"&&data.deliveryCity.trim())return data.deliveryCity;}catch{}}return initialCity();})(), name: "", phone: "+7", car: request.mode === "offer" || request.mode === "generic" ? cleanText(request.car) : "", budget: "", comment: request.mode === "generic" ? request.comment || "" : "" }));
  const editedFields = useRef(new Set<keyof LeadFormState>());
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/account/auth', {cache: 'no-store', signal: controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        const account = data?.account;
        if (!account || controller.signal.aborted) return;
        setForm(current => ({...current,
          name: editedFields.current.has('name') || current.name ? current.name : account.profileConfigured || !['Покупатель','Пользователь'].includes(account.name) ? cleanText(account.name) : '',
          phone: editedFields.current.has('phone') || current.phone.replace(/\D/g,'').length > 1 ? current.phone : normalizeRuPhone(account.phone) || current.phone,
          city: editedFields.current.has('city') || current.city ? current.city : initialCity(),
        }));
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  const [contactPreference, setContactPreference] = useState<ContactPreference>("call");
  const [messenger, setMessenger] = useState<MessengerKind>("telegram");
  const [messengerContact, setMessengerContact] = useState("+7");
  const [messengerContactKind, setMessengerContactKind] = useState<"phone" | "username">("phone");
  const [offerPreview] = useState<FavoriteLeadItem | null>(() => {
    if (request.mode !== "offer") return null;
    try { const data=JSON.parse(document.querySelector<HTMLElement>("main[data-offer-preview]")?.dataset.offerPreview || "null"); return data?.id === request.offerId ? data : null; } catch {return null;}
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [carFocused, setCarFocused] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const isFavorites = request.mode === "favorites";
  const isOffer = request.mode === "offer";
  const auction = isOffer && request.offerId.startsWith("aleado-trades-");
  const cityKey=form.city.trim();
  type Recipient={id:string;name:string;city:string;logo:string;distance:number;local:boolean};
  const [directory,setDirectory]=useState<{city:string;items:Recipient[];valid:boolean}|null>(null);
  const recipients=directory?.city===cityKey?directory.items:null;
  const [recipientId,setRecipientId] = useState("");
  const [retry,setRetry] = useState(0);
  const recipient = recipients?.find(d=>d.id===recipientId);
  useEffect(()=>{
    setDirectory(null);
    setRecipientId("");
    if(!auction||!cityKey)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>fetch("/api/dealers/auction-recipients?city="+encodeURIComponent(cityKey),{cache:"no-store",signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(v=>{if(!controller.signal.aborted)setDirectory({city:cityKey,items:v.items,valid:v.valid})})
      .catch(()=>{if(!controller.signal.aborted)setDirectory({city:cityKey,items:[],valid:true})}),220);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[auction,retry,cityKey]);
  const selectedFavorites = useMemo(() => favorites.filter((item) => selectedIds.includes(item.id)), [favorites, selectedIds]);
  const dealers = useMemo(() => Array.from(new Map(favorites.map(item => {const d=favoriteDealer(item);return [d.id,d];})).values()), [favorites]);
  const [selectedDealer, setSelectedDealer] = useState(() => dealers.length===1 ? dealers[0].id : '');
  const dealerFavorites = favorites.filter(item=>favoriteDealer(item).id===selectedDealer);
  const budgetRub = Number(form.budget.replace(/\D/g, "")) || 0;

  useEffect(() => {
    if (request.mode !== "generic") return;
    const query = cleanText(form.car);
    if (query.length < 2) { setSuggestions([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalog/models?q=${encodeURIComponent(query)}&limit=10`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        setSuggestions(Array.isArray(data?.items) ? data.items : []);
      } catch (error) { if ((error as Error)?.name !== "AbortError") setSuggestions([]); }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [form.car, request.mode]);

  useEffect(() => {
    const previous = ownerDocument.body.style.overflow;
    ownerDocument.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape" && status !== "sending") onClose(); };
    ownerDocument.defaultView?.addEventListener("keydown", keydown);
    return () => { ownerDocument.body.style.overflow = previous; ownerDocument.defaultView?.removeEventListener("keydown", keydown); };
  }, [onClose, status]);

  useEffect(() => {
    if (status === "success") panelRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [status]);

  const setField = (key: keyof LeadFormState, value: string) => { editedFields.current.add(key); setForm((current) => ({ ...current, [key]: value })); };
  const toggleFavorite = (id: string) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 5 && favoriteDealer(favorites.find(item=>item.id===id)!).id===selectedDealer ? [...current, id] : current);

  function validate() {
    if(auction && !recipient)return "Выберите дилера для заявки.";
    if (!cleanText(form.city)) return "Укажите ваш город.";
    if (!cleanText(form.name)) return "Укажите имя.";
    if (isFavorites && (!selectedDealer || selectedFavorites.some(item=>favoriteDealer(item).id!==selectedDealer))) return "Выберите одного дилера для этой заявки.";
    if (isFavorites && !selectedIds.length) return "Выберите хотя бы один автомобиль из Избранного.";
    if (contactPreference === "call") {
      if (!cleanText(form.phone)) return "Укажите телефон для звонка.";
      if (!normalizeRuPhone(form.phone)) return "Проверьте номер телефона: нужно 10 цифр после +7.";
    } else if (!cleanText(messengerContact)) {
      return `Укажите контакт в ${messenger === "telegram" ? "Telegram" : "MAX"}.`;
    }
    if (contactPreference === "message" && messengerContactKind === "phone" && !normalizeRuPhone(messengerContact)) return "Проверьте телефон аккаунта: нужно 10 цифр после +7.";
    if (contactPreference === "message" && messengerContactKind === "username" && !/^@?[A-Za-z][A-Za-z0-9_]{3,63}$/.test(cleanText(messengerContact))) return "Укажите никнейм латиницей или выберите телефон.";
    if (!isOffer && !isFavorites && !cleanText(form.car)) return "Укажите интересующий автомобиль.";
    if (!isOffer && !isFavorites && budgetRub <= 0) return "Укажите бюджет.";
    if (!consent) return "Нужно дать согласие на обработку персональных данных для отправки заявки.";
    return "";
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if(preview){setStatus("error");setMessage("Это предпросмотр формы. Отправить заявку можно на странице компании.");return;}
    const validation = validate();
    if (validation) { setStatus("error"); setMessage(validation); return; }
    setStatus("sending"); setMessage("");

    const operation = operationIdFor(request, selectedIds, recipient?.id);
    const carText = isFavorites ? selectedFavorites.map((item) => cleanText(item.title) || item.id).join("; ") : cleanText(form.car);
    const contact = messengerContactKind === "phone" ? normalizeRuPhone(messengerContact) : cleanText(messengerContact);
    const telegram = contactPreference === "message" && messenger === "telegram" ? contact : "";
    const max = contactPreference === "message" && messenger === "max" ? contact : "";

    try {
      const response = await leadFetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        operationId: operation.value,
        requestMode: request.mode,
        dealerId: auction ? recipient?.id : isFavorites ? selectedDealer : isOffer && offerPreview ? (offerPreview.id.startsWith("special_")?favoriteDealer(offerPreview).id:ownerDocument.querySelector<HTMLElement>("[data-dealer-context]")?.dataset.dealerContext||favoriteDealer(offerPreview).id) : request.mode==="generic" ? request.dealerId : undefined,
        submissionThreadToken: isOffer ? threadToken() : "",
        pageUrl: window.location.href,
        offerId: isOffer ? request.offerId : "",
        name: cleanText(form.name),
        phone: contactPreference === "call" ? normalizeRuPhone(form.phone) : messengerContactKind === "phone" ? contact : "",
        contactInputVersion: "ru-v1",
        messengerContactKind: contactPreference === "message" ? messengerContactKind : "",
        telegram,
        max,
        city: cleanText(form.city),
        car: carText,
        budgetRub: !isOffer && !isFavorites ? budgetRub : null,
        comment: cleanText(form.comment),
        source: request.source,
        contactPreference,
        messenger: contactPreference === "message" ? messenger : "",
        selectedOfferIds: isFavorites ? selectedIds : [],
        selectedOffers: isFavorites ? selectedFavorites.slice(0, 5).map((item) => ({ id: item.id, title: cleanText(item.title), totalRub: Number(item.totalRub ?? item.price ?? 0) || null, year: item.year || null, marketLabel: cleanText(item.marketLabel), href: cleanText(item.href) })) : [],
        personalDataConsent: true,
        personalDataConsentVersion: CONSENT_VERSION,
      }) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) throw new Error(json?.error || "Не удалось отправить заявку");
      clearOperationId(operation.key);
      setStatus("success");
      setMessage(`Менеджер ${contactPreference === "message" ? "напишет вам в выбранный мессенджер" : "перезвонит вам"} в рабочее время: ${MOSCOW_HOURS}.`);
    } catch (error) {
      setStatus("error");
      setMessage((error as Error)?.message || "Ошибка сети. Повторная отправка не создаст дубль заявки.");
    }
  }

  const title = auction ? "Заявка дилеру" : isFavorites ? "Рассчитать избранные автомобили" : isOffer ? "Оставить заявку на автомобиль" : "Оставить заявку";
  const intro = auction ? "Выберите компанию для проверки лота и расчёта стоимости с доставкой. Заявку получит только выбранный дилер. Ставка на аукционе не размещается." : isFavorites ? "Выберите до 5 автомобилей — рассчитаем стоимость по каждому варианту и свяжемся удобным способом." : isOffer ? "Автомобиль уже выбран. Оставьте контакты — менеджер проверит актуальность и подтвердит точный расчёт." : "Опишите, какой автомобиль нужен. Если его нет на сайте, мы всё равно проверим доступные рынки и подготовим расчёт.";

  return createPortal(
    <div className="ac-lead-dialog-backdrop fixed inset-0 z-[20000] flex items-end justify-center bg-black/70 backdrop-blur-sm lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-labelledby="ac-lead-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget && status !== "sending") onClose(); }}>
      <div className="relative w-full lg:max-w-[760px]" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" onClick={onClose} disabled={status === "sending"} className="ac-lead-sheet-handle absolute -top-8 left-1/2 z-20 flex h-8 w-24 -translate-x-1/2 items-center justify-center lg:hidden" aria-label="Свернуть форму"><span className="block h-1.5 w-12 rounded-full bg-white/60 shadow-[0_1px_5px_rgba(0,0,0,.28)]" /></button>
        <section ref={panelRef} className="ac-lead-dialog ac-hide-scrollbar max-h-[94dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--ac-surface)] px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-7 text-[var(--ac-text)] lg:max-h-[90vh] lg:rounded-[28px] lg:p-7">
          <header className="relative block min-w-0">
            {status === "success" ? <div className="flex min-w-0 items-center gap-3 pr-14"><div className="ac-success-check flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-xl font-black text-white">✓</div><h2 id="ac-lead-dialog-title" className="text-3xl font-black tracking-[-.03em]">Заявка отправлена</h2></div> : <div className="min-w-0 w-full"><h2 id="ac-lead-dialog-title" className="pr-14 text-2xl font-black tracking-[-.03em] md:text-3xl">{title}</h2><p className="mt-2 w-full max-w-none text-sm font-medium leading-6 text-[var(--ac-muted)]">{intro}</p></div>}
            <button type="button" disabled={status === "sending"} onClick={onClose} className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ac-surface-2)] text-xl font-bold disabled:opacity-40" aria-label="Закрыть">×</button>
          </header>

          {status === "success" ? <div className="mt-4"><p className="text-sm leading-6 text-[var(--ac-muted)] md:text-base">{message}</p><a href="/account" className="inline-block mt-3">Войти в кабинет</a></div> : <form data-private="true" onSubmit={submit} className="mt-6 grid gap-4">
            {auction&&<div className="block min-w-0"><FieldLabel required>Ваш город</FieldLabel><LeadCityField value={form.city} onChange={city => setField("city", city)} /></div>}
            {auction && cityKey && (recipients===null ? <p role="status">Загружаем дилеров…</p> : !directory?.valid ? <p>Выберите город из списка.</p> : recipients.length ?
              <fieldset className="min-w-0 grid gap-2" disabled={status==="sending"}>
                <legend className="mb-2 text-sm font-bold">{recipients[0].local?"Дилеры в вашем городе":"Ближайшие дилеры"}</legend>
                <div className="grid gap-2 max-h-60 overflow-y-auto">
                  {recipients.map(d=><label key={d.id} className={"flex cursor-pointer items-center gap-3 rounded-2xl border p-3 "+(recipientId===d.id?"border-green-500 bg-green-500/10":"border-[var(--ac-border)] bg-[var(--ac-surface-2)]")}>
                    {d.logo?<img alt="" src={d.logo} className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain p-1"/>:<span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--ac-surface)] font-bold">{d.name.slice(0,2)}</span>}
                    <span className="min-w-0 flex-1 break-words text-sm font-bold">{d.name}<span className="block text-xs font-medium text-[var(--ac-muted)]">{d.city}{!d.local?" · около "+d.distance.toLocaleString('ru-RU')+" км по прямой":""}</span></span>
                    <input className="h-5 w-5 shrink-0 accent-green-600" type="radio" name="auctionDealer" required checked={recipientId===d.id} onChange={()=>{setRecipientId(d.id);setStatus("idle");setMessage("")}}/>
                  </label>)}
                </div>
              </fieldset> : <p>Список дилеров недоступен. <button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Повторить</button></p>)}
            {isFavorites ? <><label className="grid gap-2 text-sm font-bold">Кому отправить заявку<select aria-label="Дилер для заявки" value={selectedDealer} onChange={event=>{setSelectedDealer(event.target.value);setSelectedIds([]);setStatus('idle');setMessage('');}} className="soft-input h-[52px] w-full rounded-2xl bg-[var(--ac-surface-2)] px-4"><option value="" disabled>Выберите дилера</option>{dealers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><p className="text-xs leading-5 text-[var(--ac-muted)]">Одна заявка — одному дилеру. Для автомобилей другой компании создайте отдельную заявку.</p>{selectedDealer&&<FavoriteSelector items={dealerFavorites} selectedIds={selectedIds} onToggle={toggleFavorite} />}</> : null}
            <div className={auction?"grid gap-3":"grid gap-3 md:grid-cols-2"}>{!auction&&<div className="block min-w-0"><FieldLabel required>Ваш город</FieldLabel><LeadCityField value={form.city} onChange={city => setField("city", city)} /></div>}<label className="block min-w-0"><FieldLabel required>Имя</FieldLabel><input value={form.name} onChange={(event) => setField("name", event.target.value)} autoComplete="name" placeholder="Как к вам обращаться" className="soft-input h-[52px] w-full rounded-2xl bg-[var(--ac-surface-2)] px-4 outline-none" /></label></div>

            <ContactChoice value={contactPreference} onChange={(value) => { setContactPreference(value); setStatus("idle"); setMessage(""); }} />
            {contactPreference === "message" ? <MessengerFields messenger={messenger} setMessenger={setMessenger} contact={messengerContact} setContact={setMessengerContact} kind={messengerContactKind} setKind={value => {setMessengerContactKind(value);setMessengerContact(value === "phone" ? "+7" : "");}} /> : <label className="block min-w-0"><FieldLabel required>Телефон</FieldLabel><PhoneInput value={form.phone} onChange={value => setField("phone", value)} /></label>}

            {!isFavorites && !isOffer ? <div className="grid gap-3 md:grid-cols-2"><label className="relative block min-w-0"><FieldLabel required>Интересующее авто</FieldLabel><input value={form.car} onChange={(event) => setField("car", event.target.value)} onFocus={() => setCarFocused(true)} onBlur={() => window.setTimeout(() => setCarFocused(false), 120)} placeholder="Например, Toyota RAV4" className="soft-input h-[52px] w-full rounded-2xl bg-[var(--ac-surface-2)] px-4 outline-none" autoComplete="off" />{carFocused && suggestions.length ? <div className="absolute left-0 right-0 top-[calc(100%+7px)] z-30 max-h-56 overflow-y-auto rounded-2xl bg-[var(--ac-surface-3)] p-2 shadow-2xl">{suggestions.map((item, index) => { const label = cleanText(item.label) || [item.make, item.model].map(cleanText).filter(Boolean).join(" "); return <button key={item.id || `${label}-${index}`} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setField("car", label); setSuggestions([]); setCarFocused(false); }} className="block min-h-10 w-full rounded-xl px-3 py-2 text-left text-sm font-bold text-[var(--ac-text)] hover:bg-white/[.07]">{label}</button>; })}</div> : null}<span className="mt-1.5 block text-[11px] font-semibold leading-4 text-[var(--ac-muted)]">Можно выбрать подсказку или написать любую марку и модель вручную.</span></label><label className="block min-w-0"><FieldLabel required>Бюджет</FieldLabel><div className="relative"><input value={formatBudgetInput(form.budget)} onChange={(event) => setField("budget", event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Например, 3 000 000" className="soft-input h-[52px] w-full rounded-2xl bg-[var(--ac-surface-2)] px-4 pr-10 outline-none" /><span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-black text-[var(--ac-muted)]">₽</span></div></label></div> : null}

            {isOffer ? <div className="flex items-center gap-3 rounded-2xl bg-[var(--ac-surface-2)] p-3">{offerPreview?.imageUrl ? <img src={offerPreview.imageUrl} alt="Выбранный автомобиль" className="h-20 w-24 shrink-0 rounded-xl object-cover" /> : <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-[var(--ac-surface-3)]" aria-hidden="true">🚘</span>}<div className="min-w-0"><div className="text-sm font-black">{offerPreview?.title || cleanText(form.car) || "Автомобиль из открытой карточки"}</div><div className="mt-1 text-xs text-[var(--ac-muted)]">{[offerPreview?.marketLabel, offerPreview?.year].filter(Boolean).join(" · ")}</div>{Number(offerPreview?.totalRub) > 0 ? <div className={`mt-1 text-sm font-bold ${offerPreview && isElectrifiedPrice(offerPreview) ? "ac-price ac-price--electrified" : ""}`}>{formatRub(Number(offerPreview?.totalRub))}</div> : null}</div></div> : null}

            <label className="block min-w-0"><FieldLabel>Комментарий</FieldLabel><textarea value={form.comment} onChange={(event) => setField("comment", event.target.value)} rows={3} placeholder="Например: нужен полный привод, светлый салон или срок покупки" className="soft-input ac-lead-comment w-full resize-none rounded-2xl bg-[var(--ac-surface-2)] px-4 py-3.5 outline-none" /></label>

            <div className="rounded-2xl bg-[var(--ac-surface-2)] p-4"><label className="flex cursor-pointer items-start gap-5"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="peer sr-only" /><ConsentMark checked={consent}/><span className="text-xs font-semibold leading-5 text-[var(--ac-muted)]"><ConsentLinks/><span className="ac-lead-required" aria-label="обязательное поле"> *</span></span></label><details className="group mt-3 text-xs leading-5 text-[var(--ac-muted)]"><summary className="flex cursor-pointer list-none items-center font-black text-[var(--ac-text)] [&::-webkit-details-marker]:hidden"><span className="mr-2 inline-block transition-transform group-open:rotate-90">▸</span><span>Что происходит с данными</span></summary><p className="mt-2">Используем имя, город, контакт и параметры автомобиля только для обработки этой заявки, подготовки подбора/расчёта и связи по заявке. Номер, время и стадия заявки связываются с посещением сайта для оценки рекламы. Рекламные рассылки без отдельного согласия не подключаются. Согласие можно отозвать через контакты сервиса.</p></details></div>

            {status === "error" && message ? <div className="ac-lead-error rounded-2xl bg-red-500/10 p-3 text-sm font-bold leading-5">{message}</div> : null}
            <button type="submit" disabled={status === "sending" || (auction && !recipient)} className="avto-button ac-colored-button min-h-14 rounded-2xl px-6 text-base font-black disabled:opacity-55">{status === "sending" ? "Отправляем…" : recipient ? "Отправить заявку · "+recipient.name : "Отправить заявку"}</button>
          </form>}
        </section>
      </div>
      <style jsx global>{`
        @keyframes acLeadSheetUp{from{transform:translateY(28px);opacity:.75}to{transform:translateY(0);opacity:1}}
        @keyframes acLeadModalIn{from{transform:translateY(10px) scale(.985);opacity:.7}to{transform:translateY(0) scale(1);opacity:1}}
        .ac-lead-dialog{animation:acLeadSheetUp .2s ease-out both;overscroll-behavior:contain}.ac-lead-favorites-list{scrollbar-width:thin}.ac-lead-capture-banner{box-shadow:none!important}
        .ac-colored-button,.ac-colored-button *,.ac-lead-capture-banner .avto-button,.ac-lead-dialog .avto-button{color:#fff!important;-webkit-text-fill-color:#fff!important}
        .ac-lead-required{color:#e31b23!important;-webkit-text-fill-color:#e31b23!important}.ac-lead-error{color:#e31b23!important;-webkit-text-fill-color:#e31b23!important}.ac-success-check{color:#fff!important;-webkit-text-fill-color:#fff!important}
        html[data-theme="light"] .ac-lead-capture-banner,html[data-theme="light"] .ac-lead-dialog{color:var(--ac-text)!important}
        html[data-theme="light"] .ac-lead-dialog .ac-lead-comment{color:#5f6878!important;-webkit-text-fill-color:#5f6878!important}
        html[data-theme="light"] .ac-lead-dialog .ac-lead-comment::placeholder{color:#8c96a7!important;opacity:1!important}
        body:has(main.ac-home-page) main.ac-home-page>div.mx-auto{padding-bottom:1rem!important}
        body:has(main.ac-home-page) .ac-public-legal-footer{margin-top:1.5rem!important}
        @media(min-width:1024px){.ac-lead-dialog{animation-name:acLeadModalIn}}
      `}</style>
    </div>, ownerDocument.body,
  );
}

function FavoritesPinnedActions({ onLead }: { onLead: () => void }) {
  return <div data-ac-favorites-bar className="fixed inset-x-0 bottom-0 z-[9000] border-t border-white/10 bg-[var(--ac-surface)] px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl md:left-1/2 md:right-auto md:bottom-5 md:w-[min(720px,calc(100vw-40px))] md:-translate-x-1/2 md:rounded-[1.6rem] md:border md:p-3"><div className="mx-auto grid max-w-3xl grid-cols-2 gap-2.5"><button type="button" onClick={onLead} className="ac-colored-button inline-flex items-center justify-center h-14 min-w-0 rounded-[1.25rem] bg-[#22B14C] px-3 text-[13px] font-black leading-none sm:text-sm">Оставить заявку</button><ShareLinkButton compactMobile className="ac-colored-button inline-flex min-h-14 items-center justify-center rounded-[1.25rem] bg-[#00A2E8] px-3 text-sm font-black" /></div></div>;
}

/** The banner belongs to its page's React tree. Appending a portal host into
 * streamed server markup before hydration caused React errors 418/422. */
export function PageLeadBanner({kind,car=""}:{kind:"brand"|"offer";car?:string}) {
  const [open,setOpen]=useState(false);
  return <div data-ac-lead-host={kind} className="col-span-full w-full">
    <GenericLeadBanner kind={kind} onOpen={()=>setOpen(true)} />
    {open ? <LeadDialog request={{mode:"generic",source:`${kind}_lead_banner`,car:kind === "brand" ? car : ""}} favorites={[]} onClose={()=>setOpen(false)} /> : null}
  </div>;
}

export function PublicLeadCaptureV2() {
  const pathname = usePathname() || "/";
  const [favorites, setFavorites] = useState<FavoriteLeadItem[]>([]);
  const [request, setRequest] = useState<LeadRequest | null>(null);

  useEffect(() => { setRequest(null); }, [pathname]);
  useEffect(()=>{const open=()=>setRequest({mode:'generic',source:'autobot_contact',car:''});window.addEventListener('autobot-contact',open);return()=>window.removeEventListener('autobot-contact',open);},[]);
  useEffect(() => {
    if (pathname !== "/autocalc") return;
    const click = (event: MouseEvent) => {
      const button = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-autocalc-lead]");
      if (!button) return;
      setRequest({mode:"generic", source:"autocalc_link_request", car:(button.dataset.autocalcLead || "Самостоятельный расчёт").split("\n")[0], comment:button.dataset.autocalcLead});
    };
    document.addEventListener("click",click);
    return () => document.removeEventListener("click",click);
  },[pathname]);


  useEffect(() => {
    const click = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const trigger = target?.closest("[data-home-lead]");
      if (!trigger || window.location.pathname !== "/") return;
      event.preventDefault();
      setRequest({mode: "generic", source: trigger.getAttribute("data-home-lead") === "home_lead_banner" ? "home_lead_banner" : "home_calculation_request", car: ""});
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);


  useEffect(() => {
    if (pathname !== "/favorites") { setFavorites([]); return; }
    const update = () => setFavorites(readFavorites()); update();
    window.addEventListener("avtocena:favorites-changed", update as EventListener); window.addEventListener("storage", update);
    return () => { window.removeEventListener("avtocena:favorites-changed", update as EventListener); window.removeEventListener("storage", update); };
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/favorites" || !favorites.length) return;
    const previous = document.body.style.paddingBottom; document.body.style.paddingBottom = "96px";
    return () => { document.body.style.paddingBottom = previous; };
  }, [favorites.length, pathname]);

  useEffect(() => {
    if (!/^\/cars\/brand\/[^/]+\/?$/.test(pathname)) return;
    const click = (event: MouseEvent) => { const target = event.target as HTMLElement | null; const button = target?.closest<HTMLAnchorElement>("main.ac-brand-catalog-page a[href='/#form']"); if (!button) return; event.preventDefault(); event.stopPropagation(); const brand = cleanText(document.querySelector<HTMLElement>("main.ac-brand-catalog-page h1")?.textContent).replace(/\s+под ключ$/i, ""); setRequest({ mode: "generic", source: "brand_lead_action", car: brand }); };
    document.addEventListener("click", click, true); return () => document.removeEventListener("click", click, true);
  }, [pathname]);

  useEffect(() => {
    if (!/^\/cars\/brand\/[^/]+\/model\/[^/]+\/?$/.test(pathname)) return;
    const click = (event: MouseEvent) => { const target = event.target as HTMLElement | null; const button = target?.closest<HTMLElement>("[data-model-lead]"); if (!button) return; event.preventDefault(); event.stopPropagation(); const heading = document.querySelector<HTMLElement>("main.ac-model-catalog-page h1"); const car = cleanText(heading?.textContent).replace(/\s+под заказ$/i, ""); setRequest({ mode: "generic", source: "model_calculation_request", car }); };
    document.addEventListener("click", click, true); return () => document.removeEventListener("click", click, true);
  }, [pathname]);

  useEffect(() => {
    if (!pathname.startsWith("/cars/offer/")) return;
    const offerId = offerRouteId(decodeURIComponent(pathname.slice("/cars/offer/".length).split("/")[0] || "")); if (!offerId) return;
    const click = (event: MouseEvent) => { const target = event.target as HTMLElement | null; const button = target?.closest<HTMLElement>("[data-offer-action='lead']"); if (!button || window.location.pathname !== pathname) return; event.preventDefault(); event.stopPropagation(); const heading = document.querySelector<HTMLElement>("main.ac-offer-page h1"); setRequest({ mode: "offer", source: "catalog_offer_request", offerId, car: cleanText(heading?.textContent) }); };
    document.addEventListener("click", click, true); return () => document.removeEventListener("click", click, true);
  }, [pathname]);

  return <>{pathname === "/favorites" && favorites.length && !request ? <FavoritesPinnedActions onLead={() => setRequest({ mode: "favorites", source: "favorites_request" })} /> : null}{request ? <LeadDialog key={`${request.mode}:${request.mode === "offer" ? request.offerId : request.source}`} request={request} favorites={favorites} onClose={() => setRequest(null)} /> : null}</>;
}
