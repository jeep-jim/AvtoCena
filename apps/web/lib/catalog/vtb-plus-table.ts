// Strictly accept the exchange grid only. No customer or account fields.
export function plusTable(text:string) {
  if(text.length>1024) throw Error('length');
  const clean=text.trim().replace(/\s+/gu,' ');
  const match=/^Сумма Базовый С ВТБ Плюс (.+)$/iu.exec(clean);
  if(!match) throw Error('header');
  let body=match[1];
  const tiers=[1,100,500000,5000000].map(fromCny=>{
    const row=/^от ([\d ]+?) *[¥￥] +(\d{1,3}[.,]\d{2,4}) *₽ +(\d{1,3}[.,]\d{2,4}) *₽(?: |$)/iu.exec(body);
    if(!row || Number(row[1].replace(/ /g,''))!==fromCny) throw Error('row');
    const rubPerCny=Number(row[3].replace(',','.'));
    if(!(rubPerCny>0 && rubPerCny<=Number(row[2].replace(',','.')))) throw Error('direction');
    body=body.slice(row[0].length);
    return {fromCny,rubPerCny};
  });
  if(body) throw Error('extra');
  return tiers;
}

export function previewQuote(value:string, now=Date.now()){
  if(!/^\d{13}(?:_\d{1,3}(?:\.\d{1,4})?){4}$/.test(value)) throw Error('format');
  const [at,...rates]=value.split('_').map(Number);
  if(at>now || now-at>=300000 || rates.some(x=>x<=0)) throw Error('expired');
  return JSON.stringify({product:'VTB_PLUS_ONLINE_RUB_TO_CNY',observedAt:new Date(at).toISOString(),
    expiresAt:new Date(at+300000).toISOString(),tiers:rates.map((rubPerCny,i)=>({fromCny:[1,100,500000,5000000][i],rubPerCny}))});
}
