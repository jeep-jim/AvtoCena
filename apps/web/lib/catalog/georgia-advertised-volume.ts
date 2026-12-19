/** A listing label is display text only. Never populate calculator fields. */
export function georgiaAdvertisedVolume(row:unknown){
 if(!row||typeof row!=='object')return;
 const {market,engineCc,fuel,powertrainKind,sourceEngineLitres}=row as Record<string,unknown>;
 if(market!=='georgia'||engineCc!=null||fuel==='electric'||powertrainKind==='electric')return;
 if(typeof sourceEngineLitres!=='string'||!/^(?:[0-9]|1[0-9])(?:\.\d{1,2})?$/.test(sourceEngineLitres)
   ||Number(sourceEngineLitres)<=0)return;
 return sourceEngineLitres.replace('.',',')+' л';
}
