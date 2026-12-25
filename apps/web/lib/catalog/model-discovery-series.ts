// Public search only. Never use a family match for specifications or pricing.
const letters:Record<string,string>={а:'a',б:'b',в:'v',с:'c',е:'e',г:'g',м:'m',р:'r',эс:'s',си:'c',джи:'g',х:'x'};
const fold=(value:string)=>letters[value]||value;
const mercedes=/^(?:mercedes|мерседес)(?:[\s-]*(?:benz|amg|бенц|maybach))?$/i;
const code=/^(gl[abceks]?|cl[asek]?|sl[ack]?|ml|eq[abcesvt]|[abcegmrstvxабвсегмрх]|эс|си|джи)[\s–—-]*(?:class|klasse|класс)?$/i;

export function seriesMatcher(make:string,query:string):((model:string)=>boolean)|undefined {
 const q=query.normalize('NFKC').trim().toLowerCase();
 if(mercedes.test(make)){
  const family=code.exec(/^(?:гелик(?:и)?|геленд?ваген(?:ы)?|gel[aä]ndewagen|g[ -]?wagen)$/.test(q)?'g':q);
  if(!family)return;
  const requested=fold(family[1]);
  return model=>{
   const name=model.normalize('NFKC').trim().toLowerCase().replace(/^mercedes(?:[\s-]+(?:benz|amg|maybach))?[\s-]+/,'').replace(/^(?:amg|maybach)[\s-]+/,'');
   const match=/^([a-zа-я]{1,3})(?=$|[\s–—-]+(?:class|klasse|класс|amg|coupe|suv|new energy|\(import\)|shooting brake|roadster|cabriolet|convertible|sedan|wagon)(?:$|[\s–—-])|[\s–—-]*\d{2,3}(?:d|e|l|de|amg)?(?:$|[\s–—-]))/.exec(name);
   return !!match&&fold(match[1])===requested;
  };
 }
 if(/^bmw$/i.test(make)){
  const series=/^([1-8])(?:[ -]*(?:series|er|серия|серии))?$/.exec(q);
  if(series)return model=>model[0]===series[1]&&/^\d(?:$|[ -]*(?:series|er|серия)\b|[1-9]\d(?:li|i|e|d|l)?\b)/i.test(model);
 }
 if(/^tesla$/i.test(make)&&/^[sxy3]$/.test(q))return model=>model.toLowerCase().replace(/^model[ -]*/,'').split(/[ -]/)[0]===q;
 if(/^mazda$/i.test(make)&&/^(?:mazda[ -]*)?[23568]$/.test(q))return model=>model.toLowerCase().replace(/^mazda[ -]*/,'').split(/[ -]/)[0].replace(/^6e$/,'6')===q.slice(-1);
}

// Short codes must start a word. TT inside quattro and LT inside Multivan
// are not badges. Preserve longer fragments such as Cross inside Aircross.
export function shortCodeMatch(name:string,key:string):boolean|undefined {
 if(!/^[a-z]{1,3}$/.test(key))return;
 if(key.length===1&&name.startsWith(key))return true;
 if(key.length===3&&name.split(' ').some(word=>word.startsWith(key)))return true;
 return name.split(' ').some(word=>word===key||(word.startsWith(key)&&/^\d/.test(word.slice(key.length))));
}
