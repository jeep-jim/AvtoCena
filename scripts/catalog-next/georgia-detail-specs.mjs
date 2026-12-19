// Called only on a reverified gallery body. The only equipment label used
// here is the supplier's explicit Gearbox field in its own section.
function readGearbox(clean,data){
 const sections=[...clean.matchAll(/<section\s+class="box"\s+aria-labelledby="h-equip"\s*>([\s\S]*?)<\/section>/gi)];
 // Unrelated equipment markup cannot invalidate verified specifications.
 if(!sections.some(section=>/gearbox\s*:/i.test(section[1])))return true;
 if(sections.length!==1||sections[0][1].length>16384)return false;
 const block=/^\s*<h2 id="h-equip">Equipment<\/h2>\s*<div class="chips">([\s\S]*)<\/div>\s*$/i.exec(sections[0][1]);
 if(!block)return false;
 const labels=[];
 const remaining=block[1].replace(/<span>([^<>]{1,256})<\/span>/gi,(_,text)=>{
  const match=/^gearbox\s*:\s*(.*)$/i.exec(text.trim());
  if(match)labels.push(match[1].toLowerCase());
  return '';
 });
 if(remaining.trim()||labels.length>1)return false;
 if(!labels.length)return true;
 const [value]=labels;
 if(!['automatic','manual','dct','cvt'].includes(value)||data.has('Transmission')&&data.get('Transmission')!==value)return false;
 data.set('Transmission',value);
 return true;
}
const readSpecs=html=>{
 const clean=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 const sections=[...clean.matchAll(/<section\s+class="box"\s+aria-labelledby="h-specs"\s*>([\s\S]*?)<\/section>/gi)];
 if(sections.length!==1)return null;
 const block=/^\s*<h2 id="h-specs">Specifications<\/h2>\s*<div class="specs">([\s\S]+)<\/div>\s*$/i.exec(sections[0][1]);
 if(!block||block[1].length>16384)return null;
 const data=new Map();
 const remaining=block[1].replace(/<div>\s*<span class="k">([^<>]{1,64})<\/span>\s*<span class="v">([^<>]{1,128})(?:<i>[^<>]{0,128}<\/i>)?<\/span>\s*<\/div>/gi,
  (_,key,value)=>{
   key=key.trim();
   if(data.has(key))return 'duplicate';
   data.set(key,value.trim().toLowerCase());return '';
  });
 return remaining.trim()||!readGearbox(clean,data)?null:data;
};
const volume=token=>{
 if(typeof token!=='string')return null;
 const m=/^(\d{1,2})[.,](\d{1,2})\s*l$/.exec(token);
 if(!m)return null;
 const step=1000/10**m[2].length,cc=Number(m[1]+m[2])*step;
 return cc>0?{cc,step}:null;
};
export function supplementAutoPapaSpecs(offer,html,origin){
 if(offer.sourceId!=='autopapa_georgia_open')return offer;
 const fields=readSpecs(html);
 if(!fields||!Number.isInteger(offer.year)||String(offer.year)!==fields.get('Year'))return offer;
 const facts=offer.operational.semanticEvidence;
 const fuel=fields.get('Engine Type'),drive=fields.get('Drive'),power=fields.get('Power'),litres=fields.get('Engine Vol');
 const drives=new Map([['four-wheel drive','awd'],['all-wheel drive','awd'],['front-wheel drive','fwd'],['rear-wheel drive','rwd']]);
 if(!['petrol','diesel'].includes(fuel)||!drives.has(drive)||!volume(litres)
   ||(power!==undefined&&!/^[1-9]\d{0,3} hp$/.test(power)))return offer;
 // An archived detail cannot fill other fields if the current normalized
 // vehicle already disagrees with its own source evidence.
 for(const key of ['year','mileageKm','engineCc','drive','fuel','transmission','powerHp','powerKw']){
  const fact=facts[key];
  if(fact?.status==='exact'&&(fact.value==null||offer[key]!==fact.value))return offer;
  if(fact?.status==='conflict'||(fact?.status==='ambiguous'&&key!=='engineCc'))return offer;
 }
 // Use the quote's half-open rounding interval. 1350 cc rounds to 1.4,
 // so a 1.3 label cannot establish that the saved detail belongs here.
 const {cc,step}=volume(litres);
 if(offer.engineCc!=null&&(!Number.isSafeInteger(offer.engineCc)||offer.engineCc<=0||
    Math.round(offer.engineCc/step)*step!==cc))return offer;
 const mileage=/^(\d{1,3}(?:[ \u00a0]\d{3})*|\d+) k\. km$/.exec(fields.get('Mileage')??'');
 if(!mileage||offer.mileageKm==null||Number(mileage[1].replace(/\s/g,''))!==offer.mileageKm)return offer;
 const previous=facts.engineCc;
 if(previous?.status==='ambiguous'&&
    (previous.source!=='autopapa_listing_card_engine'||!Array.isArray(previous.rawValues)||
     !previous.rawValues.length||previous.rawValues.length>4||!previous.rawValues.every(v=>{
      const label=volume(v);
      return label?.cc===cc&&(offer.engineCc==null||Math.round(offer.engineCc/label.step)*label.step===cc);
     })))return offer;
 const incoming={fuel,drive:drives.get(drive)};
 const transmission=fields.get('Transmission');
 if(transmission!==undefined){
  if(!['manual','automatic','cvt','dct'].includes(transmission))return offer;
  incoming.transmission=transmission;
 }
 if(power!==undefined)incoming.powerHp=Number.parseInt(power,10);
 if(offer.powerKw!=null||offer.powertrainKind&&!['combustion','unknown'].includes(offer.powertrainKind))return offer;
 for(const [key,value] of Object.entries(incoming)){
  if(['conflict','ambiguous'].includes(facts[key]?.status)||offer[key]!=null&&offer[key]!==value)return offer;
 }
 const next={...offer,operational:{...offer.operational,semanticEvidence:{...facts}}};
 const evidence=next.operational.semanticEvidence;
 const filled=[];
 for(const [key,value] of Object.entries(incoming)){
  if(offer[key]!=null||facts[key]?.status==='exact')continue;
  next[key]=value;filled.push(key);
  evidence[key]={status:'exact',value,rawValues:[{drive,fuel,transmission,powerHp:power}[key]],source:'autopapa_saved_detail',...origin};
  if(key==='fuel'){next.powertrainKind='combustion';delete next.operational.fuelDefaultBlocked;}
  if(key==='powerHp'){next.powerDataConfidence='source_exact';next.powerDataSource=offer.sourceId;}
 }
 // A decimal label is a constraint for manufacturer matching only.
 if(offer.engineCc==null&&(!previous||previous.status==='missing')){
  evidence.engineCc={status:'ambiguous',value:null,rawValues:[litres],source:'autopapa_listing_card_engine',...origin};
  filled.push('nominalLitresLabel');
 }
 if(!filled.length)return offer;
 next.operational.savedTechnicalEvidence={...origin,filled,nominalLitresLabel:litres};
 return next;
}
