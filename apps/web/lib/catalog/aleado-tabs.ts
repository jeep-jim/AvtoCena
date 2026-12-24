export function japanSectionLinks(params:Record<string,string|undefined>){
  const q=new URLSearchParams();
  for(const [k,v] of Object.entries(params)){
    if(v&&!['market','stock','page','after','cursor','preparedCut','source'].includes(k))q.set(k,v);
  }
  const sold=new URLSearchParams(q);
  const trades=new URLSearchParams(q);
  sold.delete('tradeDay');
  trades.delete('salePeriod');
  q.delete('tradeDay');
  const suffix=(p:URLSearchParams)=>p.size?'&'+p:'';
  return {auction:'/cars?market=japan'+suffix(sold),
    trades:'/cars?market=japan&stock=trades'+suffix(trades),
    green:'/cars/green'+(q.size?'?'+q:'')};
}
