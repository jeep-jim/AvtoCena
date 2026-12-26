"use client";
import {notifyEncyclopediaUpdate,ENCYCLOPEDIA_UPDATED_EVENT,ENCYCLOPEDIA_UPDATED_KEY} from "@/components/encyclopedia/updates";
import {encodeShareDraft} from "../../lib/catalog/offer-share";
import { publicProductionYears } from "../../lib/catalog/public-year-range";
import {isGreenCornerOffer} from "../../lib/catalog/green-corner-contract";
import {hasPreparedGeorgiaPresentation} from "../../lib/catalog/georgia-prepared-guard";
import {hasPreparedGreenPresentation} from "../../lib/catalog/green-prepared-guard";
import {invalidateSavedCalculationPreviews} from "./useSavedCalculationPreview";
import { OfferCopyButton } from "./OfferCopyButton";
import { OfferPdfButton } from "./OfferPdfButton";
import { parameterErrorText } from "../../lib/catalog/parameter-error-text";
import { parseEngineCc } from "../../lib/catalog/engine-input";

import type { SavedOfferCalculation } from "../../lib/catalog/saved-offer-calculation";
import { missingCustomerFields } from "../../lib/catalog/missing-customer-fields";
import {loadPublicRates,subscribePublicRates} from "../../lib/catalog/public-rates-client";
import { PriceTrend, type PublicCurrencyRate } from "./PriceTrend";
import { ResearchLink } from "./VehicleResearchLink";
import { DeliveryCityPanel } from "./DeliveryCityPanel";
import {detailCityStoragePolicy} from "../../lib/catalog/prepared-china-detail-city";
import { quoteCityDelivery, deliveryDescription } from "../../lib/catalog/city-delivery";
import type { BusinessPaymentPlan } from "../../../../packages/engine/src/types";
import { recyclingPowerInfo } from "../../lib/catalog/recycling-power";
import { RecyclingPowerLabel, RecyclingPowerExplanation, RecyclingFeeHelp } from "./RecyclingPower";
import { JapanSanctionsGuide } from "./JapanSanctionsGuide";
import powerStyles from "./RecyclingPower.module.css";
import editorStyles from "./InlineParameterPanels.module.css";
import { CalculationDateControl } from "./CalculationDateControl";
import { ElectricMotorIcon } from "./ElectricMotorIcon";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, Fuel, Zap, Truck } from "lucide-react";
import { validateCustomerParameters } from "../../lib/catalog/customer-parameters";
import { completePowerUnitDraft, powerUnitPatch, hybridResearchQuery, electricResearchQuery } from "../../lib/catalog/power-parameter-draft";
export type ParameterDraft = Record<string,string>;
const fuels = [["petrol","Бензин"],["diesel","Дизель"],["lpg","Газ LPG"],["cng","Газ CNG"],["electric","Электро"],["hybrid","Гибрид"]];
import { editorAgeDisplay, isAgeBandNote } from "./vehicle-age-display";
import { visibleBreakdownNote } from "../../lib/catalog/customs-age-label";

function Field({missing=false,label,caption,value,change,options=[],min,max,searchQuery}:{missing?:boolean;label:string;caption?:string;value:string;change:(v:string)=>void;options?:number[];min?:number;max?:number;searchQuery?:string}) {
 const id=useId();
 const [choosing,setChoosing]=useState(false);
 const engine=label==="Объём, см³";
 const [text,setText]=useState(value);
 useEffect(()=>setText(value),[value]);
 return <div className="min-w-0 text-xs font-semibold">
  <label htmlFor={id}>{caption || label}</label>
  <div className={`ac-parameter-input mt-2 flex min-h-11 overflow-hidden rounded-xl bg-[var(--ac-surface)] ${missing ? editorStyles.missingInput : ""}`}>
   <input id={id} aria-invalid={missing || undefined} aria-label={label} type={engine ? "text" : "number"} inputMode="decimal" value={engine ? text : value} min={min} max={max} step="any" onFocus={()=>setChoosing(true)} onChange={e=>engine ? setText(e.target.value) : change(e.target.value)} onBlur={()=>{if(engine){const cc=parseEngineCc(text);const next=text.trim()===""?"":cc==null?text:String(cc);setText(next);change(next);}}} onKeyDown={e=>{if(engine && e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}} className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-base text-[var(--ac-text)] outline-none"/>
   {options.length ? <button type="button" aria-label={`Выбрать: ${label}`} aria-expanded={choosing} aria-controls={`${id}-choices`} onClick={()=>setChoosing(!choosing)} className="min-h-11 min-w-11 shrink-0 px-3"><ChevronDown size={16} aria-hidden/></button> : null}
   {searchQuery ? <a href={`https://yandex.ru/search/?text=${encodeURIComponent(searchQuery)}`} target="_blank" rel="noopener noreferrer" aria-label={`Найти: ${label}`} title="Найти в Яндексе с Алисой. Проверьте источник и модификацию." className="flex min-h-11 min-w-11 shrink-0 items-center justify-center"><img src="/brands/alice.svg" alt="" width={22} height={22}/></a> : null}
  </div>
  {choosing && options.length ? <div id={`${id}-choices`} className={editorStyles.presets} aria-label={`Варианты: ${label}`}>
   {options.map(n=><button key={n} type="button" aria-pressed={value===String(n)} onClick={()=>{change(String(n));setChoosing(false);}} className="min-h-11 rounded-lg bg-[var(--ac-surface)] px-2 text-left text-sm">{n.toLocaleString("ru-RU",{useGrouping:!/^Год/i.test(label)})}</button>)}
  </div> : null}
 </div>;
}
function EngineIcon() {
 return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8h12l2 3v6H5V8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M2 11h3M19 12h3M8 5v3M15 5v3M8 17v2M16 17v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>;
}
function Tile({missing=false,label,value,valueNode,warning=false,icon,children,wide=false}:{missing?:boolean;label:string;value:string;valueNode?:ReactNode;warning?:boolean;icon:ReactNode;children:ReactNode;wide?:boolean}) {
 const ref=useRef<HTMLDetailsElement>(null);
 const id=useId();
 useEffect(()=>{
  // Closing on click preserves the first activation of an outside reset button.
  const close=(event:MouseEvent)=>{if(ref.current?.open && !ref.current.contains(event.target as Node))ref.current.open=false;};
  const escape=(event:KeyboardEvent)=>{
   if(event.key==="Escape" && ref.current?.open){event.preventDefault();ref.current.open=false;ref.current.querySelector("summary")?.focus();}
  };
  document.addEventListener("click",close);document.addEventListener("keydown",escape);
  return ()=>{document.removeEventListener("click",close);document.removeEventListener("keydown",escape);};
 },[]);
 useEffect(()=>{
  const editor=ref.current;
  if(!editor)return;
  const position=()=>{
   const body=editor.querySelector<HTMLElement>(".ac-attached-editor-body");
   if(!body)return;
   const viewport=window.visualViewport;
   const bottom=(viewport?.height ?? window.innerHeight)+(viewport?.offsetTop ?? 0);
   body.style.setProperty("--parameter-available-height",`${Math.max(100,bottom-body.getBoundingClientRect().top-12)}px`);
  };
  const toggle=()=>{
   if(!editor.open)return;
   position();
  };
  editor.addEventListener("toggle",toggle);
  window.visualViewport?.addEventListener("resize",position);
  window.addEventListener("resize",position);
  return ()=>{editor.removeEventListener("toggle",toggle);window.visualViewport?.removeEventListener("resize",position);window.removeEventListener("resize",position);};
 },[]);
 const finish=()=>{if(ref.current){ref.current.open=false;ref.current.querySelector("summary")?.focus({preventScroll:true});}};
 return <div className={`${editorStyles.tile} min-w-0 ${wide?"col-span-2":""}`} data-full-width={wide || undefined}>
  <details ref={ref} data-missing-parameter={missing || undefined} data-parameter-editor className={`${editorStyles.editor} ac-attached-editor group rounded-2xl bg-[var(--ac-surface-2)]`}>
   <summary aria-invalid={missing || undefined} id={`${id}-trigger`} aria-controls={`${id}-panel`} aria-label={`${label}: ${value}`} onClick={event=>{
    event.preventDefault();
    const current=ref.current;
    if(!current)return;
    const next=!current.open;
    if(next){
     const grid=current.closest<HTMLElement>("[data-parameter-editor-grid]");
     grid?.querySelectorAll<HTMLDetailsElement>("details[data-parameter-editor][open]").forEach(other=>{if(other!==current)other.open=false;});
    }
    current.open=next;
   }} className={`flex h-12 cursor-pointer list-none items-center gap-3 py-2 pl-4 pr-4 text-left [&::-webkit-details-marker]:hidden ${valueNode ? powerStyles.powerTile : ""} ${warning ? powerStyles.warningTile : ""}`}>
    <span className="shrink-0 text-[var(--ac-muted)]">{icon}</span><span className="min-w-0 flex-1 break-words text-xs font-bold">{valueNode ?? value}</span><ChevronDown aria-hidden size={16} className="ml-2 shrink-0 text-[var(--ac-muted)] transition-transform group-open:rotate-180"/>
   </summary>
   <div id={`${id}-panel`} data-parameter-panel role="region" aria-labelledby={`${id}-trigger`} className={editorStyles.panel}>
    <div className={`${editorStyles.body} ac-attached-editor-body`}
     onClick={event=>{if((event.target as Element).closest("button[aria-pressed]"))finish();}}
     onChange={event=>{if(event.target instanceof HTMLSelectElement && !event.target.hasAttribute("data-keep-open"))finish();}}
     onKeyDown={event=>{if(event.key==="Enter" && event.target instanceof HTMLInputElement){event.preventDefault();event.target.blur();finish();}}}
    >{children}</div>
   </div>
  </details>
 </div>;
}
export function InlineOfferParameters({calculationUnavailable=false,onKnowledgeRefresh,estimatedPowerHp,initialCurrencyRate,copyOffer,initialScenario,priceIdentity,localCitySelection=false,preparedChinaCityContext=false,preparedKoreaCityContext=false,preparedUaeCityContext=false,preparedEuropeCityContext=false,preparedGreenCityContext=false,preparedGeorgiaCityContext=false,canSave=false,savedCalculation,deliveryMarket,offerId,initial,price,originalBreakdown,afterPrice,children,priceBadges,exportWarning,reportedVolume,showCommercial=false,isPickup=false,researchContext="",autoCalculate=false,sourcePriceOnly=false}:{calculationUnavailable?:boolean;onKnowledgeRefresh?:()=>void;estimatedPowerHp?:number;initialCurrencyRate?:PublicCurrencyRate;copyOffer?:{title:string;mileageKm?:number|null};initialScenario?:{draft:ParameterDraft;calculation:SavedOfferCalculation["calculation"]}|null;priceIdentity?:{id:string;sourceId:string;offerType:string;market:string;auctionGrade?:string;preparedGeorgiaSelection?:{version:number;generationId:string;city?:string};preparedGreenSelection?:{version:number;generationId:string;city?:string}};localCitySelection?:boolean;preparedChinaCityContext?:boolean;preparedKoreaCityContext?:boolean;preparedUaeCityContext?:boolean;preparedEuropeCityContext?:boolean;preparedGreenCityContext?:boolean;preparedGeorgiaCityContext?:boolean;canSave?:boolean;savedCalculation?:Pick<SavedOfferCalculation,"version"|"draft"> & {calculation:SavedOfferCalculation["calculation"]|null;savedAt?:string;savedByName?:string}|null;offerId:string;reportedVolume?:number;autoCalculate?:boolean;sourcePriceOnly?:boolean;deliveryMarket?:string;initial:ParameterDraft;price:ReactNode;originalBreakdown?:ReactNode;afterPrice?:ReactNode;children:ReactNode;priceBadges?:ReactNode;exportWarning?:string;showCommercial?:boolean;isPickup?:boolean;researchContext?:string}) {
 const auctionPreview=offerId.startsWith("aleado-trades-");
 const originalDraft=completePowerUnitDraft(initialScenario?.draft || savedCalculation?.draft || initial);
 const [savedDraft,setSavedDraft]=useState(completePowerUnitDraft(savedCalculation?.draft || originalDraft));
 const [savedVersion,setSavedVersion]=useState(savedCalculation?.version || null);
 const [saving,setSaving]=useState(false),[saveMessage,setSaveMessage]=useState("");
 const saveDialog=useRef<HTMLDialogElement>(null);
 const [localCityEdited,setLocalCityEdited]=useState(false);
 const cityPolicy=detailCityStoragePolicy({pinnedPreparedCity:preparedChinaCityContext || preparedKoreaCityContext || preparedUaeCityContext || preparedEuropeCityContext || preparedGreenCityContext || preparedGeorgiaCityContext,initialScenario:Boolean(initialScenario),localCitySelection,canSave,localCityEdited});
 const [userEdited,setUserEdited]=useState(false);
 const [savedByName,setSavedByName]=useState(savedCalculation?.savedByName || "");
 const [savedAt,setSavedAt]=useState(savedCalculation?.savedAt || "");

 const [draft,setDraft]=useState(()=>originalDraft),[pending,setPending]=useState(false),[error,setError]=useState("");
 const [result,setResult]=useState<{totalRub:number;power30Precedent?:{kw:number;method:string;certified:false;requiresConfirmation:true};paymentPlan?:BusinessPaymentPlan;currencyRate?:PublicCurrencyRate & {sourcePrice?:number};deliveryQuote?:{status:string};customs?:{vehicleCategory?:string;tariffCode?:string;productionReferenceDate?:string;productionReferenceBasis?:string;ageBand?:string};warnings?:string[];breakdown?:{id:string;label?:string;title?:string;note?:string;amountRub:number}[]}|null>(initialScenario?.calculation || savedCalculation?.calculation || null);
 const revision=useRef(0);
 const [rateRevision,setRateRevision]=useState(0);
 const latestRatesKey=useRef("");
 useEffect(()=>{
  if(preparedChinaCityContext || preparedKoreaCityContext || preparedUaeCityContext || preparedEuropeCityContext || preparedGreenCityContext || preparedGeorgiaCityContext)return;
   const apply=(rates:PublicCurrencyRate[])=>{
   const key=rates.map(r=>[r.currency,r.rateDate,r.effectiveRate].join(":")).sort().join("|");
   const prior=latestRatesKey.current;latestRatesKey.current=key;
   const saved=(initialScenario?.calculation||savedCalculation?.calculation)?.currencyRate || initialCurrencyRate;
   const live=saved&&rates.find(r=>r.currency===saved.currency);
   const stale=live&&saved&&(!saved.rateSource||saved.rateSource.startsWith("cbr"))&&String(live.rateDate||"")>=String(saved.rateDate||"")&&Math.abs(live.effectiveRate-saved.effectiveRate)>1e-9;
   if(prior?prior!==key:stale)setRateRevision(n=>n+1);
  };
  const unsubscribe=subscribePublicRates(apply);void loadPublicRates().then(apply).catch(()=>{});
  return unsubscribe;
 },[offerId,preparedChinaCityContext,preparedKoreaCityContext,preparedUaeCityContext,preparedEuropeCityContext,preparedGreenCityContext,preparedGeorgiaCityContext]);
 // Empty optional values equal omitted values, so returning to today restores the original scenario.
 const dirty=Object.keys({...originalDraft,...draft}).some(key=>(draft[key]??"")!==(originalDraft[key]??""));
 const syncBlocked=useRef(false),syncPending=useRef(false);
 syncBlocked.current=userEdited||saving||!!initialScenario;
 useEffect(()=>{
  const refresh=()=>{if(syncBlocked.current||document.hidden){syncPending.current=true;return;}onKnowledgeRefresh?.();invalidateSavedCalculationPreviews();};
  const storage=(event:StorageEvent)=>{if(event.key===ENCYCLOPEDIA_UPDATED_KEY)refresh();};
  const visible=()=>{if(!document.hidden&&syncPending.current){syncPending.current=false;refresh();}};
  window.addEventListener(ENCYCLOPEDIA_UPDATED_EVENT,refresh);window.addEventListener('storage',storage);document.addEventListener('visibilitychange',visible);
  return()=>{window.removeEventListener(ENCYCLOPEDIA_UPDATED_EVENT,refresh);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visible);};
 },[onKnowledgeRefresh,offerId]);
 const incoming=JSON.stringify([savedCalculation?.version,savedCalculation?.calculation,calculationUnavailable,originalDraft]),lastIncoming=useRef(incoming);
 useEffect(()=>{
  if(userEdited||saving||initialScenario)return;
  if(syncPending.current&&!document.hidden){syncPending.current=false;onKnowledgeRefresh?.();}
  if(lastIncoming.current===incoming)return;lastIncoming.current=incoming;revision.current++;
  const next=localCityEdited?{...originalDraft,deliveryCity:draft.deliveryCity}:originalDraft;
  setDraft(next);setSavedDraft(completePowerUnitDraft(savedCalculation?.draft||next));setSavedVersion(savedCalculation?.version||null);
  setResult(localCityEdited?null:savedCalculation?.calculation||null);setError('');
 },[incoming,userEdited,saving,initialScenario,onKnowledgeRefresh]);
 const [knowledgeRetry,setKnowledgeRetry]=useState(false);
 const [quoteRefreshRequested,setQuoteRefreshRequested]=useState(false);
 const saveDirty=Object.keys({...savedDraft,...draft}).some(key=>(savedDraft[key]??"")!==(draft[key]??""));
 async function save(){
  const version=revision.current;
  setSaving(true);setSaveMessage("");
  try {
   const response=await fetch(`/api/catalog/offer/${encodeURIComponent(offerId)}/save`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({draft,version:savedVersion})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error || "Не удалось сохранить");
   const page=document.querySelector<HTMLElement>("[data-offer-id]");
   if(page){if(data.calculation)page.dataset.offerSavedVersion=data.version;else delete page.dataset.offerSavedVersion;}
   setSaveMessage(auctionPreview?"Характеристики сохранены для этого лота.":data.calculation===null?`Характеристики сохранены. ${data.calculationWarning||"Для стоимости заполните недостающие параметры."}`:data.knowledgeWarning || (data.knowledgeSaved?"Сохранено. Параметры переданы в энциклопедию и совместимые автомобили.":"Расчёт сохранён."));setKnowledgeRetry(Boolean(data.knowledgeWarning));setSavedVersion(data.version);setSavedAt(data.savedAt);setSavedByName(data.savedByName || "Сотрудник");setSavedDraft(completePowerUnitDraft(data.draft));
   if(version===revision.current){if(!auctionPreview)setResult(data.calculation);setUserEdited(false);setQuoteRefreshRequested(false);}
   invalidateSavedCalculationPreviews(offerId);
   if(data.knowledgeSaved)notifyEncyclopediaUpdate();

  }catch(error){setSaveMessage(error instanceof Error?error.message:"Не удалось сохранить");}
  finally{setSaving(false);}
 }
 function change(key:string,value:string,manual=true){if(draft[key]===value)return;if(manual)setUserEdited(true);const page=document.querySelector<HTMLElement>("[data-offer-id]");if(page)delete page.dataset.offerSavedVersion;revision.current++;setSaveMessage("");setResult(null);setError("");setPending(true);setDraft(old=>({...old,...powerUnitPatch(key,value,old),...(key==="year"?{productionMonth:"",productionDay:""}:{}),...(key==="fuel"?{hybridKind:"",icePowerKw:"",icePowerHp:"",power30MinKw:"",power30MinHp:"",powerKw:""}:{})}));}
 useEffect(()=>{
  if(initialScenario && !dirty && !rateRevision){setResult(initialScenario.calculation);setPending(false);return;}
  if(savedCalculation && !auctionPreview && !dirty && !rateRevision){setResult(savedCalculation.calculation);setPending(false);return;}
  if(!dirty && !autoCalculate && !rateRevision){setPending(false);setError("");setResult(null);return;}
  const version=revision.current;
  try{validateCustomerParameters(draft);}catch(e){setPending(false);setError(parameterErrorText(e,draft));return;}
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   setPending(true);
   try{
    const response=await fetch(`/api/catalog/offer/${encodeURIComponent(offerId)}/calculate`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft),signal:controller.signal});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||"Не удалось рассчитать");
    if(version===revision.current && !controller.signal.aborted)setResult(data);
   }catch(e){if(!controller.signal.aborted && version===revision.current)setError(e instanceof Error?e.message:"Не удалось рассчитать");}
   finally{if(!controller.signal.aborted && version===revision.current)setPending(false);}
  },600);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[draft,dirty,offerId,autoCalculate,rateRevision]);
 const estimated30Active=Number(draft.power30MinKw)>0 && Number(draft.power30MinKw)===Number(result?.power30Precedent?.kw || initial._power30EstimateKw);
 const estimatedPowerActive=Boolean(estimatedPowerHp && !savedCalculation?.calculation && Number(draft.powerHp)===estimatedPowerHp);
 const deliveryQuote=quoteCityDelivery(draft.deliveryCity,deliveryMarket);
 const restoredQuoteUnavailable=!auctionPreview&&(calculationUnavailable||savedCalculation?.calculation===null)&&!initialScenario;
 const showCalculation=dirty || Boolean(result) || restoredQuoteUnavailable;
 // A seller price is not a stale delivered estimate: keep its explicit label while missing data blocks calculation.
 const keepSellerPrice=sourcePriceOnly && !result && !restoredQuoteUnavailable;
 const includesDelivery=Boolean(draft.deliveryCity)&&(!result?.deliveryQuote||result.deliveryQuote.status==="estimated");
 const powerInfo = recyclingPowerInfo({powerHp:draft.powerHp,powerKw:draft.powerKw,fuel:draft.fuel,vehicleCategory:draft.vehicleCategory,powertrainKind:draft.fuel==="hybrid"?draft.hybridKind:draft.fuel==="electric"?"electric":"combustion"});
 const powerLabel = draft.powerHp ? `${Number(draft.powerHp).toLocaleString("ru-RU",{maximumFractionDigits:2})} л.с.` : "Указать мощность";
 const pairedPower = Boolean(Number(draft.powerKw) > 0);
 const field=(key:string,label:string,options:number[]=[],min?:number,max?:number,searchQuery?:string,caption?:string)=><Field missing={missingFields.has(key)} label={label} caption={caption} value={draft[key]||""} change={v=>change(key,v)} options={options} min={min} max={max} searchQuery={searchQuery}/>;
 const commercialVisible=showCommercial || isPickup || draft.vehicleCategory === "N1";
 const missingFields=missingCustomerFields(draft,commercialVisible);
 const vehicleLine=result?.breakdown?.find(row=>row.id==="car");
 const detailLines=result?.breakdown?.filter(row=>row!==vehicleLine) || [];
 const ageInBreakdown=detailLines.some(row=>isAgeBandNote(row.note));
 const unconfirmedModelYear=priceIdentity?.sourceId==="kcar_korea_open" && draft.year===initial.year && !draft.productionMonth;
 const hybridQuery=draft.fuel==="electric" ? electricResearchQuery(researchContext,draft.year||"") : hybridResearchQuery(researchContext,draft.year||"",draft.engineCc||"");
 const hybridHelp=<ResearchLink query={hybridQuery} label={draft.fuel==="electric" ? "Алиса покажи 30-минутную мощность" : "Алиса покажи тип гибрида и мощность"} compact />;
 const currentYear = new Date().getFullYear();
 const yearOptions = publicProductionYears();
 const savedGeorgiaContext=preparedGeorgiaCityContext&&hasPreparedGeorgiaPresentation(priceIdentity);
 const savedGreenContext=preparedGreenCityContext&&hasPreparedGreenPresentation(priceIdentity);
 const preparedContext=preparedChinaCityContext||preparedKoreaCityContext||preparedUaeCityContext||preparedEuropeCityContext||preparedGreenCityContext||preparedGeorgiaCityContext;
 return <div data-share-prepared-georgia={savedGeorgiaContext?priceIdentity?.preparedGeorgiaSelection?.generationId:undefined} data-share-prepared-green={savedGreenContext?priceIdentity?.preparedGreenSelection?.generationId:undefined} data-share-city={draft.deliveryCity || ""} data-share-error={error || (restoredQuoteUnavailable&&!result?"saved_quote_requires_calculation":undefined)} data-share-estimate={result && (dirty || savedCalculation && preparedContext || !savedGreenContext && !savedGeorgiaContext && (initialScenario || estimatedPowerActive)) ? encodeShareDraft(draft) : undefined} data-share-year={draft.year} data-share-engine-cc={draft.engineCc} data-share-fuel={draft.fuel} data-share-pending={pending || undefined} className={`ac-inline-parameters ${showCalculation?"ac-personal-parameters":""}`}>
  {result ? <div aria-live="polite" aria-busy={pending}>
   <PriceTrend hideAuctionGrade panel className="ac-offer-price-panel" highlightElectrified={["electric","hybrid"].includes(draft.fuel)} label={auctionPreview?(includesDelivery?"Ориентир по аналогам с доставкой":"Ориентир по аналогам без доставки"):includesDelivery ? ((estimatedPowerActive || estimated30Active) ? "Предварительно под ключ" : "Стоимость под ключ") : "Ориентир без доставки"} priceClassName="text-3xl md:text-4xl" offer={{...priceIdentity,totalRub:result.totalRub,sourcePrice:result.currencyRate?.sourcePrice,sourceCurrency:result.currencyRate?.currency,calculationSnapshot:{currencyRate:result.currencyRate}}} />
   {priceBadges ? <div className="mt-3 flex justify-end">{priceBadges}</div> : null}
  </div> : !showCalculation || keepSellerPrice ? price : <div className="ac-offer-price-panel rounded-[1.35rem] bg-[var(--ac-surface-2)] p-4" role="status">{pending?"Пересчитываем…":error||(restoredQuoteUnavailable?"Характеристики сохранены. Для актуальной цены выполните расчёт.":"Заполните параметры для расчёта")}{restoredQuoteUnavailable&&!pending&&!dirty?<button type="button" className="mt-3 min-h-11 rounded-xl bg-red-500 px-4 font-bold text-white" onClick={()=>{setQuoteRefreshRequested(true);setPending(true);setRateRevision(value=>value+1);}}>Рассчитать стоимость</button>:null}</div>}
  {!result && (keepSellerPrice || (!dirty && autoCalculate)) ? <p role="status" className="mt-3 text-xs text-[var(--ac-muted)]" data-parameter-calculation-status>{pending?"Рассчитываем стоимость под ключ…":error||"Для расчёта под ключ заполните характеристики автомобиля."}</p> : null}
  {exportWarning ? <JapanSanctionsGuide description={exportWarning} variant="detail" /> : null}
  {reportedVolume ? <p className="mt-2 text-xs text-[var(--ac-muted)]">Объём {reportedVolume} см³ указан в аукционных данных и может быть округлён. Расчёт ориентировочный; точный объём уточняется по документам или у менеджера.</p> : null}
  {estimated30Active ? <p role="note" data-power30-precedent className="mt-2 text-xs text-[var(--ac-muted)]">30-минутная мощность {Number(draft.power30MinKw).toLocaleString("ru-RU")} кВт — оценка по близкой версии, не подтверждённая характеристика этой машины. Расчёт предварительный — подтвердите мощность по документам автомобиля.</p> : null}
  {afterPrice}
  <DeliveryCityPanel value={draft.deliveryCity||""} persistSelection={cityPolicy.persistSelection} syncStored={cityPolicy.syncStored} syncStoredOnMount={cityPolicy.syncStoredOnMount} onStoredChange={city=>change("deliveryCity",city,false)} onChange={city=>{setLocalCityEdited(true);change("deliveryCity",city);}} description={deliveryDescription(deliveryQuote)}/>

  {result?.breakdown?.length ? <details open={auctionPreview || undefined} className="ac-offer-breakdown group mt-4 min-w-0 rounded-[1.35rem] bg-[var(--ac-surface-2)]">
   <summary className={"cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden"}>
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold tracking-[-0.02em]">Структура цены</h2><ChevronDown aria-hidden size={17} className="mr-1 shrink-0 transition-transform group-open:rotate-180" /></div>
    {vehicleLine ? <div data-price-line="car" data-price-amount-rub={vehicleLine.amountRub} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 text-xs font-medium">
     <span className="flex min-w-0 items-baseline gap-2 text-[var(--ac-muted)]"><span>{auctionPreview ? <span title="Медиана цен продажи похожих автомобилей на аукционах">Средняя цена рынка</span> : isGreenCornerOffer(priceIdentity) ? "Стоимость автомобиля — инвойс (CIF)" : "Цена автомобиля"}</span><span className="mb-1 min-w-3 flex-1 border-b border-dotted border-[var(--ac-border)]" /></span>
     <span className="whitespace-nowrap font-bold">{Math.round(vehicleLine.amountRub).toLocaleString("ru-RU")} ₽{isGreenCornerOffer(priceIdentity) ? <span className="block text-right text-[11px]">{Number(result.currencyRate?.sourcePrice).toLocaleString("ru-RU")} JPY</span> : null}</span>
    </div> : null}
   </summary>
   {String(result.currencyRate?.rateSource)==="vtb_online" ? <p className="px-4 pb-3 text-xs text-[var(--ac-muted)]">ВТБ Онлайн · 1 ¥ ≈ {Number(result.currencyRate?.effectiveRate).toLocaleString("ru-RU",{maximumFractionDigits:5})} ₽ · {new Date(String(result.currencyRate?.rateDate)).toLocaleString("ru-RU",{timeZone:"Europe/Moscow"})} МСК. Источник — «Первый счёт». Точный курс при оплате.</p> : null}
   {isGreenCornerOffer(priceIdentity) ? <p className="px-4 pb-3 text-xs text-[var(--ac-muted)]">Инвойс — сумма счёта на автомобиль на условиях CIF: стоимость, страхование и фрахт до порта назначения. Доставка до границы уже включена. Рубли — по курсу АТБ, таможня — от инвойса в иенах по курсу ЦБ.</p> : null}
   <div className="px-4 pb-4">
    <dl className="ac-price-costs text-xs">{detailLines.map((row,i)=>{const note=visibleBreakdownNote(row.note);return <div key={`${row.id}-${i}`} data-price-line={row.id} data-price-amount-rub={row.amountRub} className="ac-cost-row gap-y-1"><dt><span className="ac-cost-label">{row.label||row.title||row.id}</span>{note ? <p className="mt-1 text-[11px] font-normal text-[var(--ac-muted)]">{note}</p> : null}</dt><dd className="ac-cost-amount">{Math.round(row.amountRub).toLocaleString("ru-RU")} ₽</dd>{/utilization|утил/i.test(`${row.id} ${row.title||row.label||""}`) ? <div className="col-span-2"><RecyclingFeeHelp info={powerInfo} /></div> : null}</div>})}</dl>
   </div>
  </details> : null}
  {!showCalculation ? originalBreakdown : null}
  {estimatedPowerActive ? <p className="mt-3 text-xs text-[var(--ac-muted)]" data-power-estimate-note>Для предварительного расчёта используется мощность {estimatedPowerHp} л.с. Проверьте её по документам или измените вручную.</p> : null}
  {result?.customs?.productionReferenceBasis==="new_model_year_scenario"?<p className="mt-3 text-xs text-[var(--ac-muted)]">{draft.year} — модельный год. Расчёт как для нового автомобиля; дату выпуска уточните по документам.</p>:null}
  <OfferParameterEditors hideAge={ageInBreakdown || unconfirmedModelYear} estimated30Active={estimated30Active} draft={draft} change={change} showCommercial={commercialVisible} isPickup={isPickup} researchContext={researchContext}/>
  {canSave && ((userEdited && saveDirty)||knowledgeRetry||restoredQuoteUnavailable&&quoteRefreshRequested&&Boolean(result)) ? <div className="mt-4"><button type="button" onClick={()=>saveDialog.current?.showModal()} disabled={saving || pending} className="min-h-12 w-full rounded-2xl bg-red-500 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{saving?"Сохраняем…":"Сохранить характеристики"}</button></div> : null}
  {copyOffer ? <OfferCopyButton offerId={offerId} title={copyOffer.title} mileageKm={copyOffer.mileageKm} draft={draft} pending={pending || saving}/> : null}
  {canSave ? <OfferPdfButton offerId={offerId} draft={draft} /> : null}
  {canSave ? <dialog ref={saveDialog} aria-labelledby="save-calculation-title" className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-[var(--ac-border)] bg-[var(--ac-surface)] p-5 text-[var(--ac-text)] shadow-2xl backdrop:bg-black/60">
   <h2 id="save-calculation-title" className="text-lg font-bold">Подтверждаете изменение характеристик?</h2>
   <p className="mt-3 text-sm">{result?"Изменения применятся к этой карточке и совместимым версиям автомобиля в энциклопедии. Связанные прежние значения обновятся и у похожих автомобилей на всех рынках. Город доставки сохранится только в ссылке на этот расчёт и в PDF.":"Заполненные характеристики сохранятся в этой карточке. Неизвестные значения останутся пустыми. Стоимость можно рассчитать после уточнения недостающих данных."}</p>
   <div className="mt-5 flex gap-3"><button type="button" onClick={()=>{saveDialog.current?.close();void save();}} className="min-h-11 flex-1 rounded-xl bg-red-500 px-4 font-bold text-white">Да</button><button type="button" autoFocus onClick={()=>saveDialog.current?.close()} className="min-h-11 flex-1 rounded-xl bg-[var(--ac-surface-2)] px-4 font-bold">Нет</button></div>
  </dialog> : null}
  {canSave && saveMessage ? <p role="status" className="mt-2 text-sm text-[var(--ac-text)]">{saveMessage}</p> : null}
  {canSave && savedAt ? <p className="mt-3 text-xs text-[var(--ac-muted)]">Последнее сохранение характеристик {new Date(savedAt).toLocaleString("ru-RU",{timeZone:"Asia/Krasnoyarsk",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})}{savedByName ? <> · <span className="font-semibold">{savedByName}</span></> : null}</p> : null}
  {children}
  <style dangerouslySetInnerHTML={{ __html: `.ac-inline-parameters input[type="number"]{appearance:textfield;-moz-appearance:textfield}.ac-inline-parameters input[type="number"]::-webkit-inner-spin-button,.ac-inline-parameters input[type="number"]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}html[data-theme="light"] .ac-inline-parameters input[type="date"],html[data-theme="light"] .ac-inline-parameters select,html[data-theme="light"] .ac-inline-parameters option{color:var(--ac-text)!important;-webkit-text-fill-color:var(--ac-text);background-color:var(--ac-surface);color-scheme:light}.ac-inline-parameters input,.ac-inline-parameters select{border:0;outline:none}.ac-parameter-input:focus-within,.ac-attached-editor select:focus-visible,.ac-attached-editor input[type="date"]:focus-visible{box-shadow:inset 0 0 0 2px var(--ac-muted)}.ac-attached-editor-body{scrollbar-width:thin;scrollbar-color:var(--ac-muted) transparent}.ac-attached-editor-body::-webkit-scrollbar{width:5px}.ac-attached-editor-body::-webkit-scrollbar-track{background:transparent}.ac-attached-editor-body::-webkit-scrollbar-thumb{background:var(--ac-muted);border:0;border-radius:9px}.ac-attached-editor[open]{box-shadow:0 12px 24px rgba(0,0,0,.15)}.ac-attached-editor input{font-size:16px}html[data-theme="light"] body .ac-offer-page .ac-attached-editor,html[data-theme="light"] body .ac-offer-page .ac-specifications-trigger,html[data-theme="light"] body .ac-offer-page .ac-offer-breakdown{border:1px solid var(--ac-border)!important}.ac-personal-parameters .ac-original-calculation{display:none}.ac-inline-parameters select{appearance:none;padding-right:42px;background-repeat:no-repeat;background-size:14px;background-position:right 18px center;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")}` }} />
 </div>;
}

/** Shared by saved vehicle cards and the standalone calculator. No network or storage writes. */
export function OfferParameterEditors({hideAge=false,estimated30Active=false,draft,change,showCommercial=false,isPickup=false,researchContext=""}:{hideAge?:boolean;estimated30Active?:boolean;draft:ParameterDraft;change:(key:string,value:string)=>void;showCommercial?:boolean;isPickup?:boolean;researchContext?:string}) {
 const commercialVisible=showCommercial || isPickup || draft.vehicleCategory === "N1";
 const missingFields=missingCustomerFields(draft,commercialVisible);
 const powerInfo=recyclingPowerInfo({powerHp:draft.powerHp,powerKw:draft.powerKw,fuel:draft.fuel,vehicleCategory:draft.vehicleCategory,powertrainKind:draft.fuel==="hybrid"?draft.hybridKind:draft.fuel==="electric"?"electric":"combustion"});
 const powerLabel=draft.powerHp?`${Number(draft.powerHp).toLocaleString("ru-RU",{maximumFractionDigits:2})} л.с.`:"Указать мощность";
 const pairedPower=Boolean(Number(draft.powerKw)>0);
 const field=(key:string,label:string,options:number[]=[],min?:number,max?:number,searchQuery?:string,caption?:string)=><Field missing={missingFields.has(key)} label={label} caption={caption} value={draft[key]||""} change={v=>change(key,v)} options={options} min={min} max={max} searchQuery={searchQuery}/>;
 const hybridQuery=draft.fuel==="electric"?electricResearchQuery(researchContext,draft.year||""):hybridResearchQuery(researchContext,draft.year||"",draft.engineCc||"");
 const hybridHelp=<ResearchLink query={hybridQuery} label={draft.fuel==="electric"?"Алиса покажи 30-минутную мощность":"Алиса покажи тип гибрида и мощность"} compact/>;
 const currentYear=new Date().getUTCFullYear();
 const yearOptions=publicProductionYears();
 const age=hideAge ? null : editorAgeDisplay(draft);
 return <div className="ac-inline-parameters">
  {age ? <p className="mt-3 text-xs text-[var(--ac-muted)]" data-vehicle-age>{age}</p> : null}
  <div data-parameter-editor-grid className={`${editorStyles.grid} mt-4 grid grid-cols-2 items-start gap-2.5`}>
   <Tile missing={missingFields.has("year")} label="Дата выпуска" value={draft.year?`${draft.year}${draft.productionMonth?`/${draft.productionMonth.padStart(2,"0")}`:""} г.`:"Дата выпуска"} icon={<CalendarDays size={16}/>}>
    <div className={editorStyles.dateFields} data-parameter-date-fields>
     <label>Год<select aria-invalid={missingFields.has("year") || undefined} aria-label="Год выпуска" value={draft.year||""} onChange={e=>change("year",e.target.value)}><option value="">—</option>{yearOptions.map(year=><option key={year} value={year}>{year}</option>)}</select></label>
     <label>Месяц<select aria-label="Месяц выпуска" value={draft.productionMonth||""} onChange={e=>change("productionMonth",e.target.value)}><option value="">—</option>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{String(i+1).padStart(2,"0")}</option>)}</select></label>
     <label>День<input aria-label="День выпуска (если известен)" type="number" inputMode="numeric" min={1} max={31} step={1} placeholder="—" value={draft.productionDay||""} onChange={e=>change("productionDay",e.target.value)}/></label>
     <CalculationDateControl value={draft.customsCalculationDate||""} onChange={value=>change("customsCalculationDate",value)} />
     <span className={editorStyles.dateHint}>{draft.customsCalculationDate ? <button type="button" className={editorStyles.todayButton} aria-label="Считать таможню на сегодня" onClick={()=>change("customsCalculationDate","")}>На сегодня</button> : "По умолчанию"}</span>
    </div>
    <p className={editorStyles.note}>Вверху — выпуск авто по документам. Ниже — дата, на которую считаем его возраст.</p>
    <details className={editorStyles.help}><summary>Как учитывается дата</summary><p>Без даты расчёт на сегодня. Для M1: до 3 лет включительно, свыше 3 до 5 включительно, старше 5. Если день неизвестен — 15-е число; если месяц неизвестен — 1 июля.</p></details>
    {Number(draft.year)===currentYear+1&&!draft.productionMonth?<p className="mt-2 text-xs text-[var(--ac-muted)]">{draft.year} — модельный год. Расчёт как для нового автомобиля; дату выпуска уточните по документам.</p>:null}
   </Tile>
   <Tile missing={missingFields.has("engineCc")} label="Объём двигателя" value={draft.fuel==="electric"?"Без ДВС":draft.engineCc?`${Number(draft.engineCc).toLocaleString("ru-RU")} см³`:"Указать объём"} icon={<EngineIcon/>}>
    {draft.fuel==="electric"?<p className="text-xs">Для электромобиля объём ДВС не требуется.</p>:field("engineCc","Объём, см³",[660,998,1197,1498,1598,1998,2498,2998],300,10000)}
    {draft.fuel!=="electric" ? <p className={editorStyles.note}>Выберите точный объём или введите свой. Например, 1,5 л в названии не заменяет объём в см³ из документов.</p> : null}
   </Tile>
   <Tile missing={missingFields.has("fuel") || (draft.vehicleCategory==="N1" && missingFields.has("hybridKind"))} label="Топливо" value={fuels.find(([key])=>key===draft.fuel)?.[1]||"Указать топливо"} icon={<Fuel size={16}/>}>
    <div className={editorStyles.fuelChoices} data-parameter-fuel-choices>
     {fuels.map(([key,label])=><button type="button" key={key} aria-pressed={draft.fuel===key} onClick={()=>change("fuel",key)}>{label}</button>)}
    </div>
    {draft.fuel==="hybrid" ? hybridHelp : null}
    {draft.fuel==="hybrid" && draft.vehicleCategory==="N1"?<label className={editorStyles.hybridField}>Тип гибрида<select aria-invalid={missingFields.has("hybridKind") || undefined} aria-label="Тип гибрида" value={draft.hybridKind||""} onChange={e=>change("hybridKind",e.target.value)} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--ac-surface)] px-3"><option value="">Выберите тип</option><option value="series_hybrid">Последовательный — колёса приводит электромотор</option><option value="other_hybrid">Другой — ДВС тоже может приводить колёса</option></select></label>:null}
   </Tile>
   <Tile missing={missingFields.has("powerHp")} label="Мощность" value={`${powerLabel}${pairedPower ? ` / ${Number(draft.powerKw).toLocaleString("ru-RU",{maximumFractionDigits:2})} кВт` : ""}`} valueNode={pairedPower ? <RecyclingPowerLabel hpLabel={powerLabel} info={powerInfo} kw={draft.powerKw} showKw /> : undefined} warning={Boolean(powerInfo?.borderline)} icon={<Zap size={16}/>}>
    <div className={editorStyles.twoColumns}>
     {field("powerHp","Мощность, л.с.",[50,75,90,100,120,140,150,160,180,200,250,300,400,500],1,2500)}
     {!["electric","hybrid"].includes(draft.fuel) ? field("powerKw","Мощность, кВт (если известна)",[],0.1,2000,undefined,"Мощность, кВт") : null}
    </div>
    {powerInfo?.borderline ? <details className={editorStyles.help}><summary>Почему повышенный утильсбор?</summary><RecyclingPowerExplanation info={powerInfo} /></details> : null}
    {!["electric","hybrid"].includes(draft.fuel) ? <p className={editorStyles.note}>Если кВт указаны, расчёт использует их без округления до л.с. При изменении л.с. кВт пересчитываются автоматически. При изменении кВт л.с. также пересчитываются автоматически. Значения нужно сверить с документами. Если в источнике только 160 л.с., точные кВт нужно уточнить перед оплатой.</p> : null}
   </Tile>
   {commercialVisible ? <Tile missing={["vehicleCategory","grossVehicleWeightKg","n1IceFuel"].some(key=>missingFields.has(key))} wide label={isPickup && draft.vehicleCategory === "N1" ? "Полная масса пикапа" : "Категория и масса"} value={isPickup && draft.vehicleCategory === "N1" ? (draft.grossVehicleWeightKg ? `Пикап · ${Number(draft.grossVehicleWeightKg).toLocaleString("ru-RU")} кг` : "Полная масса пикапа · указать") : draft.vehicleCategory ? `${draft.vehicleCategory === "N1" ? "N1 · Пикап / грузовой" : "M1 · Легковой"}${draft.vehicleCategory === "N1" && draft.grossVehicleWeightKg ? ` · ${Number(draft.grossVehicleWeightKg).toLocaleString("ru-RU")} кг` : ""}` : "Категория и масса · указать"} icon={<Truck size={16}/>}>
    {!isPickup || draft.vehicleCategory !== "N1" ? <><p className="text-xs leading-5 text-[var(--ac-muted)]">Выберите категорию по СБКТС или ЭПТС.</p>
    <label className="block text-xs font-semibold">Категория транспортного средства<select aria-invalid={missingFields.has("vehicleCategory") || undefined} aria-label="Категория транспортного средства" value={draft.vehicleCategory||""} onChange={e=>change("vehicleCategory",e.target.value)} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--ac-surface)] px-3"><option value="">Выберите категорию</option><option value="N1">N1 · Пикап / грузовой до 3,5 т</option><option value="M1">M1 · Легковой</option></select></label></> : <p className="text-xs text-[var(--ac-muted)]">Полную массу берём из характеристик автомобиля. При необходимости её можно уточнить здесь.</p>}
    {draft.vehicleCategory === "N1" ? <>
      {field("grossVehicleWeightKg","Полная разрешённая масса, кг",[2500,2800,3000,3200,3500],1,3500,`${researchContext} ${draft.year} ${draft.engineCc} см³ ${draft.fuel} полная разрешённая максимальная масса GVWR кг технические характеристики`)}
      <p className="text-xs leading-5 text-[var(--ac-muted)]">В списке примеры значений, а не характеристики этого авто. Выберите или введите массу из документов; значок Алисы поможет найти данные вашей модификации.</p>
      {field("transportToBorderRub","Доставка до границы РФ, ₽",[],0,10000000,`${researchContext} доставка автомобиля до границы России стоимость перевозки маршрут`)}
      <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={!draft.transportToBorderRub} onClick={()=>change("transportToBorderRub","")} className="min-h-11 rounded-lg bg-[var(--ac-surface)] px-3 text-xs">По настройкам рынка</button><button type="button" aria-pressed={draft.transportToBorderRub==="0"} onClick={()=>change("transportToBorderRub","0")} className="min-h-11 rounded-lg bg-[var(--ac-surface)] px-3 text-xs">Уже включена в цену · 0 ₽</button></div>
      <p className="text-xs leading-5 text-[var(--ac-muted)]">Или введите сумму из предложения перевозчика. Результат поиска — ориентир, не подтверждённый тариф.</p>
      <p className="text-xs leading-5 text-[var(--ac-muted)]">Доставка входит в таможенную стоимость N1 и заменяет строку логистики в этом расчёте. Пустое поле — расходы рынка; 0 — доставка включена в цену.</p>
      <p className="text-xs leading-5 text-[var(--ac-muted)]">Максимальная масса с людьми и грузом (GVWR). Снаряжённая масса и грузоподъёмность не подходят.</p>
      {draft.fuel === "hybrid" && draft.hybridKind !== "series_hybrid" ? <label className="block text-xs font-semibold">Топливо ДВС гибрида<select aria-invalid={missingFields.has("n1IceFuel") || undefined} aria-label="Топливо ДВС гибрида" value={draft.n1IceFuel||""} onChange={e=>change("n1IceFuel",e.target.value)} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--ac-surface)] px-3"><option value="">Укажите</option><option value="petrol">Бензин</option><option value="diesel">Дизель</option></select></label> : null}
    </> : null}
   </Tile> : null}
   {["electric","hybrid"].includes(draft.fuel) && !(draft.vehicleCategory === "N1" && draft.hybridKind !== "other_hybrid")?<Tile missing={["hybridKind","power30MinKw","icePowerKw"].some(key=>missingFields.has(key))} wide label={draft.fuel==="hybrid"?"Мощность гибрида":"30-минутная мощность"} value={draft.fuel==="hybrid" && !draft.hybridKind?"Гибрид: укажите тип и мощность":draft.power30MinKw?`${estimated30Active?"≈ ":""}${Number(draft.power30MinKw.replace(",",".")).toLocaleString("ru-RU",{maximumFractionDigits:2})} кВт · 30 минут`:"Указать 30-минутную мощность"} icon={<ElectricMotorIcon/>}>
    {hybridHelp}
    {draft.fuel==="hybrid" ? <label className={editorStyles.hybridField}>Тип гибрида<select aria-invalid={missingFields.has("hybridKind") || undefined} aria-label="Тип гибрида для расчёта" data-keep-open value={draft.hybridKind||""} onChange={e=>change("hybridKind",e.target.value)} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--ac-surface)] px-3"><option value="">Укажите по документам автомобиля</option><option value="series_hybrid">Последовательный — колёса приводит электромотор</option><option value="other_hybrid">Другой — ДВС тоже может приводить колёса</option></select></label> : null}
    <p className={editorStyles.note}>30-минутная мощность электромоторов — отдельное значение из СБКТС, ЭПТС или подтверждающих документов. Максимальная мощность из рекламы сюда не подходит. Если моторов несколько, нужна подтверждённая сумма их 30-минутных мощностей.</p>
    <div className={editorStyles.twoColumns}>{field("power30MinKw","30-минутная мощность, кВт",[],0.1,2000,undefined,"30 минут, кВт")}{field("power30MinHp","30-минутная мощность, л.с.",[],0.1,2720,undefined,"30 минут, л.с.")}</div>
    {draft.fuel==="hybrid" ? <><p className={editorStyles.note}>Мощность ДВС — только бензинового или дизельного двигателя, без электромоторов. Общая мощность гибридной установки не заменяет это значение.</p><div className={editorStyles.twoColumns}>{field("icePowerKw","Мощность ДВС, кВт",[],0.1,2000,undefined,"ДВС, кВт")}{field("icePowerHp","Мощность ДВС, л.с.",[],0.1,2720,undefined,"ДВС, л.с.")}</div></> : null}
    {!draft.power30MinKw ? <p role="status" className={editorStyles.note}>Оставьте мощность пустой до подтверждения по документам. Полный расчёт недоступен; не вводите случайное значение.</p> : null}
    <p className={editorStyles.note}>Введите кВт или л.с. — второе поле заполнится автоматически. Когда обязательные поля заполнены, цена пересчитается сама. Ответ Алисы сверяйте с документами именно этой модификации.</p>
   </Tile>:null}
  </div>
  <style dangerouslySetInnerHTML={{ __html: `.ac-inline-parameters input[type="number"]{appearance:textfield;-moz-appearance:textfield}.ac-inline-parameters input[type="number"]::-webkit-inner-spin-button,.ac-inline-parameters input[type="number"]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}html[data-theme="light"] .ac-inline-parameters input[type="date"],html[data-theme="light"] .ac-inline-parameters select,html[data-theme="light"] .ac-inline-parameters option{color:var(--ac-text)!important;-webkit-text-fill-color:var(--ac-text);background-color:var(--ac-surface);color-scheme:light}.ac-inline-parameters input,.ac-inline-parameters select{border:0;outline:none}.ac-parameter-input:focus-within,.ac-attached-editor select:focus-visible,.ac-attached-editor input[type="date"]:focus-visible{box-shadow:inset 0 0 0 2px var(--ac-muted)}.ac-attached-editor-body{scrollbar-width:thin;scrollbar-color:var(--ac-muted) transparent}.ac-attached-editor-body::-webkit-scrollbar{width:5px}.ac-attached-editor-body::-webkit-scrollbar-track{background:transparent}.ac-attached-editor-body::-webkit-scrollbar-thumb{background:var(--ac-muted);border:0;border-radius:9px}.ac-attached-editor[open]{box-shadow:0 12px 24px rgba(0,0,0,.15)}.ac-attached-editor input{font-size:16px}html[data-theme="light"] body .ac-offer-page .ac-attached-editor,html[data-theme="light"] body .ac-offer-page .ac-specifications-trigger,html[data-theme="light"] body .ac-offer-page .ac-offer-breakdown{border:1px solid var(--ac-border)!important}.ac-personal-parameters .ac-original-calculation{display:none}.ac-inline-parameters select{appearance:none;padding-right:42px;background-repeat:no-repeat;background-size:14px;background-position:right 18px center;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")}` }} />
 </div>;
}
