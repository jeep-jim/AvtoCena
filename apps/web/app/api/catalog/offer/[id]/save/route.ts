import {aleadoId,upcomingAleado} from '@/lib/catalog/aleado-identity';
import {aleadoDetail} from '@/lib/catalog/aleado-local';
import {cleanPartialSavedDraft} from '@/lib/catalog/partial-saved-calculation-input';
import {withCatalogEditorialSnapshot} from '@/lib/catalog/editorial';
import {editorialCalculationOffer} from '@/lib/catalog/prepared-editorial-detail';
import {revalidatePath} from 'next/cache';
import {isPlatformTeam} from '@/lib/platform-access';
import {rememberManagementCalculation,rememberManagementEditorial} from '@/lib/catalog/management-knowledge';
import {hasCrmPermission} from "@/lib/crm-permissions";
import {recordCrmActivity,activityChanges,activityPerson} from "@/lib/crm-activity";
import { NextResponse } from "next/server";
import { getCurrentUser, isCrmRole } from "@/lib/auth";
import { isCalculationOriginAllowed } from "@/lib/catalog/calculation-request-origin";
import { getOfferFromCurrentShard } from "@/lib/catalog/storage";
import { validateCustomerParameters } from "@/lib/catalog/customer-parameters";
import { parameterErrorText } from "@/lib/catalog/parameter-error-text";
import { calculateOfferWithCustomerParametersDetailed } from "@/lib/catalog/customs-pricing";
import { getSavedOfferEdit, saveOfferDraft, saveOfferCalculation, SavedCalculationConflict } from "@/lib/catalog/saved-offer-calculation";

export const dynamic = "force-dynamic";
export async function POST(request:Request,{params}:{params: Promise<{id:string}>}) {
  const headers={"Cache-Control":"no-store"};
  if(!isCalculationOriginAllowed(request))return NextResponse.json({error:"Недопустимый источник запроса"},{status:403,headers});
  const user=await getCurrentUser();
  if(!user || !isPlatformTeam(user) || !hasCrmPermission(user,"calculations"))return NextResponse.json({error:"Требуется вход сотрудника"},{status:403,headers});
  const body=await request.text();
  if(body.length>4096)return NextResponse.json({error:"Слишком большой запрос"},{status:413,headers});
  let draft, expectedVersion;
  try { const input=JSON.parse(body); draft=cleanPartialSavedDraft(input.draft); expectedVersion=typeof input.version==="string"?input.version:null; }
  catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Проверьте параметры"},{status:400,headers});}
  // Authoritative current inventory: never save or resurrect an expired offer from a cached page.
  const id=(await params).id;
  const current=aleadoId(id)?aleadoDetail(id):await getOfferFromCurrentShard(id);
  const input=current?await editorialCalculationOffer(current):null;
  const offer=input?.offer;
  if(!offer)return NextResponse.json({error:"Объявление больше недоступно"},{status:404,headers});
  return withCatalogEditorialSnapshot(input!.snapshot,async()=>{
  let parameters:ReturnType<typeof validateCustomerParameters>|undefined;
  let calculationWarning=input?.sourceResetPending?'Исходные данные ещё не обновились. Укажите подтверждённую цену и характеристики перед расчётом.':'';
  try{parameters=validateCustomerParameters(draft);}catch(error){calculationWarning=parameterErrorText(error,draft);}
  const result=parameters&&!upcomingAleado(offer)&&!input?.sourceResetPending?await calculateOfferWithCustomerParametersDetailed(offer,parameters):null;
  if(result&&!result.ok)calculationWarning=result.error;
  try {
    const previous=await getSavedOfferEdit(offer);
    const saved=result?.ok?await saveOfferCalculation(offer,draft,result.calculation,user.id,expectedVersion,user.displayName):await saveOfferDraft(offer,draft,user.id,expectedVersion,user.displayName);
    let knowledgeSaved=false;
    const changedFuel=saved.draft.fuel;
    const fuelEdit=Boolean(!saved.calculation&&changedFuel&&changedFuel!==(previous?.draft.fuel||offer.fuel)
      &&(!saved.draft.year||Number(saved.draft.year)===offer.year)
      &&offer.operational?.chassisCode);
    if(isPlatformTeam(user)&&fuelEdit){
      try{
        const specifications:Record<string,string>={fuel:changedFuel};
        if(changedFuel==='hybrid'&&['other_hybrid','series_hybrid'].includes(saved.draft.hybridKind))
          specifications.powertrainKind=saved.draft.hybridKind;
        await rememberManagementEditorial(offer,{version:saved.version,updatedAt:saved.savedAt,updatedBy:user.id,specifications});
        knowledgeSaved=true;
      }catch(error){console.error('management_fuel_save_failed',error)}
    }
    if(isPlatformTeam(user)&&saved.calculation){
      try{await rememberManagementCalculation(offer,saved as import("@/lib/catalog/saved-offer-calculation").SavedOfferCalculation,previous?.draft);knowledgeSaved=true;}
      catch(error){console.error("management_knowledge_save_failed",error);}
    }
    await recordCrmActivity(user,{id:`calculation_${saved.version}`,type:"calculation_saved",title:saved.calculation?"Изменены параметры и стоимость автомобиля":"Сохранены характеристики автомобиля",entityType:"offer",entityId:offer.id,entityLabel:[offer.make,offer.model,offer.year].filter(Boolean).join(" "),href:`/cars/offer/${encodeURIComponent(offer.id)}${saved.calculation?`?calculation=${encodeURIComponent(saved.version)}`:''}`,changes:[...activityChanges(previous?.draft||{},saved.draft,{year:"Год",engineCc:"Объём, см³",powerHp:"Мощность, л.с.",powerKw:"Мощность, кВт",fuel:"Топливо",hybridKind:"Тип гибрида",power30MinKw:"30-минутная мощность",deliveryCity:"Город доставки"}),{label:"Стоимость, ₽",before:String(previous?.calculation?.totalRub||offer.totalRub||""),after:String(saved.calculation?.totalRub||"")}]});
    revalidatePath('/cars','layout');
    return NextResponse.json({knowledgeSaved,calculationWarning:saved.calculation?undefined:calculationWarning,knowledgeWarning:(saved.calculation||fuelEdit)&&isPlatformTeam(user)&&!knowledgeSaved?"Изменения сохранены. Общую память обновить не удалось; повторите сохранение.":undefined,version:saved.version,editRevision:saved.editRevision,savedAt:saved.savedAt,savedByName:user.displayName,draft:saved.draft,calculation:saved.calculation},{headers});
  } catch(error) {
    if(error instanceof SavedCalculationConflict)return NextResponse.json({error:error.message},{status:409,headers});
    console.error("offer_calculation_save_failed",error);
    return NextResponse.json({error:"Не удалось сохранить. Попробуйте ещё раз."},{status:503,headers});
  }
  });
}
