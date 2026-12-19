// Evidence only. The cycle already reads and verifies every paid feed row.
// Label mentions are not a trim assignment or a claim about provider limits.
const clean=v=>typeof v==='string'?v.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim():'';
const number=v=>['string','number'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())
 &&Number.isFinite(Number(v))&&Number(v)>0?Number(v):null;
const group=()=>({rows:0,unknownHp:0,through160:0,above160:0,minHp:null,maxHp:null,
 unknownEur:0,minEur:null,maxEur:null,gFamily:0,g63:0,g450d:0,g500:0});
function add(stats,hp,eur,labels){
 stats.rows++;
 if(hp===null)stats.unknownHp++;
 else{
  stats[hp>160?'above160':'through160']++;
  stats.minHp=Math.min(stats.minHp??hp,hp);stats.maxHp=Math.max(stats.maxHp??hp,hp);
 }
 if(eur===null)stats.unknownEur++;
 else{stats.minEur=Math.min(stats.minEur??eur,eur);stats.maxEur=Math.max(stats.maxEur??eur,eur);}
 for(const match of labels)stats[match]++;
}
function labels(mark,...fields){
 if(!/^MERCEDES(?: BENZ| AMG)?$/.test(clean(mark)))return [];
 const values=fields.map(clean);
 const result=[];
 for(const [key,re] of [['g63',/\bG *63\b/],['g450d',/\bG *450 *D\b/],['g500',/\bG *500\b/]])
  if(values.some(v=>re.test(v)))result.push(key);
 if(result.length||values.some(v=>/\bG *(?:CLASS|KLASSE)\b/.test(v)))result.push('gFamily');
 return result;
}
export function europeFeedEvidence(){
 const fresh=()=>({all:group(),since2022:group()});
 const stages={saved:fresh(),admittedByOriginal:fresh(),projection:fresh()};
 const differences={hpChangedOrLost:0,priceChangedOrLost:0,driveChangedOrLost:0,ccChangedOrLost:0};
 function record(stage,year,hp,eur,matches){
  add(stage.all,hp,eur,matches);
  if(Number.isSafeInteger(year)&&year>=2022)add(stage.since2022,hp,eur,matches);
 }
 function original(stage,data){
  record(stage,number(data.year),number(data.horse_power),number(data.price_eur),
   labels(data.mark,data.model,data.title,data.sub_title));
 }
 return {
  saved(data){original(stages.saved,data);},
  admitted(data,offer,row){
   original(stages.admittedByOriginal,data);
   record(stages.projection,number(row.year),number(row.powerHp),number(row.sourcePrice),
    labels(row.make,row.model,row.trim,row.sourceTitle));
   for(const [field,key] of [['powerHp','hp'],['sourcePrice','price'],['drive','drive'],['engineCc','cc']])
    if(offer[field]!=null&&offer[field]!==row[field])differences[key+'ChangedOrLost']++;
  },
  summary(){return structuredClone({stages,differences});}
 };
}
