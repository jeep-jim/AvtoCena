import {createHash} from 'node:crypto';

export const EUROPE_DETAIL_CANDIDATE_LIMIT=3;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const finite=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=Number.MAX_SAFE_INTEGER;
const positive=value=>finite(value)&&value>0;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=value=>{if(!value)throw Error('europe_local_live_saved_detail');};
const fields=['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
  'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'];

/** Executed inside the already opened public detail, without changing state.
 * Only a bounded projection of the ordinary client props/DOM leaves the page.
 * No component name, private saved author, storage, endpoint or mutation is used. */
export function readEuropePublicDetailState(main) {
  const invalid=()=>({valid:false});
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const text=value=>typeof value==='string'&&value.length<=200&&!/[\x00-\x1f\x7f]/.test(value);
  const panels=main.querySelectorAll('.ac-inline-parameters[data-share-city]');
  if(panels.length!==1)return invalid();
  const outer=panels[0],fiberKeys=Object.keys(outer).filter(key=>key.startsWith('__reactFiber$'));
  if(fiberKeys.length!==1)return invalid();
  let fiber=outer[fiberKeys[0]];const matches=[];
  for(let depth=0;fiber&&depth<32;depth++,fiber=fiber.return){
    const p=fiber.memoizedProps;
    if(typeof fiber.type==='function'&&object(p)&&p.preparedEuropeCityContext===true
      &&p.deliveryMarket==='europe'&&typeof p.offerId==='string'&&Object.hasOwn(p,'savedCalculation'))matches.push(p);
  }
  if(matches.length!==1)return invalid();
  const p=matches[0],identity=p.priceIdentity;
  if(!object(identity)||![p.offerId,identity.id,identity.market,identity.sourceId,identity.offerType].every(text))return invalid();
  const saved=p.savedCalculation,known=['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
    'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'];
  let savedProjection=null;
  if(saved!==null){
    if(!object(saved)||!text(saved.version)||!object(saved.draft)||Object.keys(saved.draft).length>known.length
      ||Object.keys(saved.draft).some(key=>!known.includes(key))||known.some(key=>!text(saved.draft[key])))return invalid();
    let calculation=null;
    if(saved.calculation!==null){
      const value=saved.calculation;
      if(!object(value)||!Array.isArray(value.breakdown)||value.breakdown.length<1||value.breakdown.length>128
        ||value.breakdown.some(row=>!object(row)||!text(row.id)||typeof row.amountRub!=='number')
        ||!object(value.deliveryQuote)||!text(value.deliveryQuote.city))return invalid();
      calculation={totalRub:value.totalRub,deliveryCity:value.deliveryQuote.city,
        breakdown:value.breakdown.map(row=>({id:row.id,amountRub:row.amountRub}))};
    }
    savedProjection={version:saved.version,draft:Object.fromEntries(known.map(key=>[key,saved.draft[key]])),calculation};
  }
  const labels={year:'Год выпуска',productionMonth:'Месяц выпуска',productionDay:'День выпуска (если известен)',
    customsCalculationDate:'Дата таможенного расчёта',engineCc:'Объём, см³',powerHp:'Мощность, л.с.',
    powerKw:'Мощность, кВт (если известна)',power30MinKw:'30-минутная мощность, кВт',icePowerKw:'Мощность ДВС, кВт',
    vehicleCategory:'Категория транспортного средства',grossVehicleWeightKg:'Полная разрешённая масса, кг',
    n1IceFuel:'Топливо ДВС гибрида',transportToBorderRub:'Доставка до границы РФ, ₽'};
  const controls={};
  for(const [key,label]of Object.entries(labels)){
    const nodes=outer.querySelectorAll('input[aria-label="'+label+'"],select[aria-label="'+label+'"]');
    if(nodes.length>1||nodes.length===1&&!text(nodes[0].value))return invalid();
    controls[key]=nodes.length?nodes[0].value:null;
  }
  const hybrid=[...outer.querySelectorAll('select[aria-label="Тип гибрида"],select[aria-label="Тип гибрида для расчёта"]')];
  if(hybrid.length>1||hybrid.length===1&&!text(hybrid[0].value))return invalid();
  controls.hybridKind=hybrid.length?hybrid[0].value:null;
  const fuels={Бензин:'petrol',Дизель:'diesel','Газ LPG':'lpg','Газ CNG':'cng',Электро:'electric',Гибрид:'hybrid'};
  const selectedFuel=[...outer.querySelectorAll('[data-parameter-fuel-choices] button[aria-pressed="true"]')];
  if(selectedFuel.length>1)return invalid();
  controls.fuel=selectedFuel.length?fuels[selectedFuel[0].textContent.trim()]??null:'';
  const pricePanels=outer.querySelectorAll('.ac-offer-price-panel'),cityPanels=outer.querySelectorAll('[data-city-delivery]');
  if(pricePanels.length!==1||cityPanels.length!==1)return invalid();
  const price=pricePanels[0],buttons=[...price.querySelectorAll('button')],priceText=price.innerText;
  const amounts=price.querySelectorAll('.ac-price');
  if(priceText.length>2048||amounts.length>1)return invalid();
  const ledger=[...outer.querySelectorAll('[data-price-line][data-price-amount-rub]')];
  if(ledger.length>128)return invalid();
  const attrs=Object.fromEntries(['city','error','estimate','year','engine-cc','fuel','pending'].map(key=>[key,outer.getAttribute('data-share-'+key)]));
  return {valid:true,policy:{offerId:p.offerId,identity:{id:identity.id,market:identity.market,sourceId:identity.sourceId,offerType:identity.offerType},
    initialScenarioNull:p.initialScenario===null,canSave:p.canSave,autoCalculate:p.autoCalculate,
    calculationUnavailable:p.calculationUnavailable===true},saved:savedProjection,
    dom:{attrs,controls,mainAmount:main.getAttribute('data-offer-price-rub'),priceText,
      primaryPriceText:amounts.length?amounts[0].innerText:null,
      priceVisible:price.clientWidth>0&&price.clientHeight>0,statusRole:price.getAttribute('role'),
      recalculateButton:buttons.length===1&&buttons[0].textContent.trim()==='Рассчитать стоимость'&&!buttons[0].disabled,
      cityVisible:cityPanels[0].clientWidth>0&&cityPanels[0].clientHeight>0&&cityPanels[0].innerText.includes(attrs.city||'\u0000'),
      ledger:ledger.map(row=>({id:row.getAttribute('data-price-line'),amount:row.getAttribute('data-price-amount-rub')}))}};
}

/** A saved edit is never a replacement for the separate pristine price gate.
 * The publicly observable state does not prove why an old quote was refused. */
export function checkedEuropePublicDetailState(value,car,city) {
  const p=value?.policy,dom=value?.dom,a=dom?.attrs,c=dom?.controls,saved=value?.saved;
  need(value?.valid===true&&object(p)&&object(dom)&&object(a)&&object(c)
    &&p.offerId===car.id&&p.identity?.id===car.id&&p.identity?.market==='europe'
    &&p.identity?.sourceId==='mobile_de_open'&&p.identity?.offerType==='fixed'&&car.paidMobilede===true
    &&p.initialScenarioNull===true&&p.canSave===false&&p.autoCalculate===false
    &&a.city===city&&a.pending===null&&dom.priceVisible===true&&dom.cityVisible===true&&positive(car.totalRub));
  const amount=dom.mainAmount===null?null:Number(dom.mainAmount);
  const shown=price=>amount===price&&dom.mainAmount!==null
    &&String(dom.priceText).replace(/[^0-9]/g,'').includes(String(Math.round(price)));
  if(saved===null){
    need(p.calculationUnavailable===false&&a.error===null&&shown(car.totalRub));
    return {state:'pristine',identitySha256:hash(car.id),versionSha256:null,draftSha256:null,
      ledgerSha256:null,listTotalRub:car.totalRub,displayedTotalRub:car.totalRub,ledgerRows:0,parametersPassed:true};
  }
  need(object(saved)&&typeof saved.version==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(saved.version)
    &&object(saved.draft)&&same(Object.keys(saved.draft).sort(),[...fields].sort())
    &&fields.every(key=>typeof saved.draft[key]==='string'&&saved.draft[key].length<=100&&!/[\x00-\x1f\x7f]/.test(saved.draft[key])));
  const draft=saved.draft;
  need(draft.deliveryCity===city&&a.year===draft.year&&a['engine-cc']===draft.engineCc&&a.fuel===draft.fuel
    &&['year','productionMonth','productionDay','customsCalculationDate','fuel'].every(key=>c[key]===draft[key])
    &&(draft.fuel==='electric'||c.engineCc===draft.engineCc)
    &&Object.entries(c).every(([key,value])=>value===null||!draft[key]||value===draft[key]));
  // Empty inputs remain unknown; only supplied values are required to be valid.
  for(const [key,min,max,integer]of [['year',1886,new Date().getUTCFullYear()+1,true],['productionMonth',1,12,true],
    ['productionDay',1,31,true],['engineCc',0,10000,true],['powerHp',0,2500,false],['powerKw',0,2000,false],
    ['power30MinKw',0,2000,false],['icePowerKw',0,2000,false],['grossVehicleWeightKg',0,3500,true],['transportToBorderRub',0,10000000,false]]){
    if(draft[key]){const n=Number(draft[key]);need(finite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n)));}
  }
  for(const [key,choices]of [['fuel',['petrol','diesel','lpg','cng','electric','hybrid']],
    ['hybridKind',['series_hybrid','other_hybrid']],['vehicleCategory',['M1','N1']],['n1IceFuel',['petrol','diesel']]])
    need(!draft[key]||choices.includes(draft[key]));
  const common={identitySha256:hash(car.id),versionSha256:hash(saved.version),draftSha256:hash(draft),
    listTotalRub:car.totalRub,parametersPassed:true};
  if(saved.calculation===null){
    need(dom.mainAmount===null&&a.estimate===null&&a.error==='saved_quote_requires_calculation'
      &&dom.statusRole==='status'&&dom.recalculateButton===true&&dom.ledger.length===0
      &&dom.priceText.replace(/\s+/g,' ').trim().replace(/ ?Рассчитать стоимость$/,'').trim()
        ==='Характеристики сохранены. Для актуальной цены выполните расчёт.');
    return {...common,state:'restored_saved_edit_requires_quote',ledgerSha256:null,displayedTotalRub:null,ledgerRows:0};
  }
  const calculation=saved.calculation,lines=calculation?.breakdown;
  need(object(calculation)&&positive(calculation.totalRub)&&calculation.deliveryCity===city
    &&a.error===null&&typeof a.estimate==='string'&&a.estimate.length>0&&shown(calculation.totalRub)
    &&typeof dom.primaryPriceText==='string'&&dom.primaryPriceText.replace(/[^0-9]/g,'')===String(Math.round(calculation.totalRub))
    &&Array.isArray(lines)&&lines.length>=1&&lines.length<=128&&lines.every(row=>object(row)&&typeof row.id==='string'
      &&row.id.length>0&&row.id.length<=200&&!/[\x00-\x1f\x7f]/.test(row.id)&&finite(row.amountRub))
    &&new Set(lines.map(row=>row.id)).size===lines.length
    &&Math.abs(lines.reduce((sum,row)=>sum+row.amountRub,0)-calculation.totalRub)<=1e-6);
  const sorted=rows=>rows.map(row=>[row.id,row.amountRub]).sort((a,b)=>a[0].localeCompare(b[0]));
  need(Array.isArray(dom.ledger)&&dom.ledger.length===lines.length&&dom.ledger.every(row=>row.amount!==null&&row.amount!=='')
    &&same(sorted(lines),sorted(dom.ledger.map(row=>({id:row.id,amountRub:Number(row.amount)})))));
  return {...common,state:'restored_saved_quote',ledgerSha256:hash(sorted(lines)),
    displayedTotalRub:calculation.totalRub,ledgerRows:lines.length};
}

export function europeSavedDetailWitnessesPassed(report) {
  const proof=report?.detailWitnesses,cases=proof?.cases;
  if(!object(proof)||!same(Object.keys(proof).sort(),['candidateLimit','cases','kind','version'])
    ||proof.version!==1||proof.kind!=='europe-saved-detail-witnesses-v1'||proof.candidateLimit!==EUROPE_DETAIL_CANDIDATE_LIMIT
    ||!Array.isArray(cases)||cases.length<1||cases.length>EUROPE_DETAIL_CANDIDATE_LIMIT
    ||report.detailClickAttempts!==cases.length||!Number.isSafeInteger(report.detailHttpResponses)
    ||report.detailHttpResponses<cases.length||report.detailHttpResponses>256||report.detailHttpFailures!==0
    ||report.backNavigationPassed!==true||new Set(cases.map(row=>row?.identitySha256)).size!==cases.length)return false;
  return cases.every((row,index)=>object(row)&&same(Object.keys(row).sort(),['backPassed','displayedTotalRub','draftSha256',
    'galleryImageCount','galleryPassed','identitySha256','ledgerRows','ledgerSha256','listTotalRub','navigationPassed',
    'parametersPassed','state','versionSha256','viewports'])&&digest(row.identitySha256)&&positive(row.listTotalRub)
    &&['parametersPassed','galleryPassed','navigationPassed','backPassed'].every(key=>row[key]===true)
    &&Number.isSafeInteger(row.galleryImageCount)&&row.galleryImageCount>=2&&same(row.viewports,[390,1440])
    &&(index===cases.length-1?row.state==='pristine'&&row.versionSha256===null&&row.draftSha256===null
      &&row.ledgerSha256===null&&row.ledgerRows===0&&row.displayedTotalRub===row.listTotalRub
      &&row.galleryImageCount===report.galleryImageCount:
      digest(row.versionSha256)&&digest(row.draftSha256)&&(row.state==='restored_saved_edit_requires_quote'
        ?row.displayedTotalRub===null&&row.ledgerSha256===null&&row.ledgerRows===0
        :row.state==='restored_saved_quote'&&positive(row.displayedTotalRub)&&digest(row.ledgerSha256)
          &&Number.isSafeInteger(row.ledgerRows)&&row.ledgerRows>=1&&row.ledgerRows<=128)));
}
