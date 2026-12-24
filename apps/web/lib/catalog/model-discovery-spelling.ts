// Search spellings only. The market's original model is the submitted identity.
import {pinyinNames} from './model-discovery-pinyin';
const spoken:Record<string,string[]>={
 rav:['рав'],x5:['икс пять'],x6:['икс шесть'],x3:['икс три'],x7:['икс семь'],
 aqua:['аква'],freed:['фрид'],swift:['свифт'],forester:['форестер'],outback:['аутбек'],
 solaris:['солярис'],elantra:['элантра'],avante:['аванте'],rio:['рио'],optima:['оптима'],
 caravan:['караван'],voyager:['вояджер'],patrol:['патрол'],teana:['теана'],murano:['мурано'],
 ranger:['рейнджер'],mustang:['мустанг'],wrangler:['ранглер'],cherokee:['чероки'],grand:['гранд'],
 cayman:['кайман'],passat:['пассат'],jetta:['джетта'],transporter:['транспортер'],multivan:['мультивен'],
 nx:['никс','эн икс','эникс','нх','н икс'],rx:['эр икс','рх'],gx:['джи икс','гх'],lx:['эл икс','лх'],
 ux:['ю икс','ух'],es:['эс','и эс'],is:['ай эс'],ls:['эл эс'],qx:['ку икс','кью икс'],
 'rav4':['рав 4','рав четыре'], 'cr-v':['срв','си ар ви'], 'hr-v':['хрв','эйч ар ви'],
 'c-hr':['си эйч ар','снр'],'x-trail':['икстрейл','х трейл','икс трейл'],
 'land cruiser':['лэнд крузер','ленд крузер','крузак'], 'land cruiser prado':['прадо'],
 'range rover':['рендж ровер','рэйндж ровер'], 'g-class':['гелик','гелендваген','гелендваген г класс'],
 'model':['модель'],series:['серия'],class:['класс'],cross:['кросс'],yaris:['ярис'],camry:['камри','кэмри'],
 corolla:['королла'],prius:['приус'],alphard:['альфард'],harrier:['харриер','харриэр'],highlander:['хайлендер'],
 crown:['краун'],hiace:['хайс','хиэйс','хайэйс'],fortuner:['фортунер'],sienna:['сиенна'],
 fit:['фит'],civic:['сивик'],accord:['аккорд'],vezel:['везел'],stepwgn:['степвагон','степ вагон'],
 qashqai:['кашкай'],leaf:['лиф'],note:['ноут'],juke:['жук','джук'],outlander:['аутлендер'],pajero:['паджеро'],
 tucson:['туссан','туксун'],sportage:['спортейдж','спортаж'],sorento:['соренто'],santa:['санта'],fe:['фе'],
 tiguan:['тигуан'],touareg:['туарег'],polo:['поло'],golf:['гольф'],octavia:['октавия'],kodiaq:['кодиак','кодьяк'],
 coolray:['кулрей'],monjaro:['монжаро'],jolion:['джолион'],tiggo:['тигго'],atlas:['атлас'],haval:['хавал'],
 cayenne:['кайен','кайенн'],macan:['макан'],panamera:['панамера'],focus:['фокус'],explorer:['эксплорер'],
 gle:['гле','джи эл и'],glc:['глц','джи эл си'],gls:['джи эл эс'],vito:['вито'],sprinter:['спринтер'],
};
Object.setPrototypeOf(spoken,null);
const ru:Record<string,string>={a:'а',b:'б',c:'к',d:'д',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'дж',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',q:'к',r:'р',s:'с',t:'т',u:'у',v:'в',w:'в',x:'кс',y:'и',z:'з'};
const codes:Record<string,string>={x:'икс',q:'ку',a:'а',b:'б',c:'си',e:'е',g:'джи',s:'эс',m:'эм',v:'ви',z:'зет',cx:'сх',mx:'мх',rx:'рх',nx:'нх',lx:'лх',gx:'гх',es:'ес',gls:'глс',glc:'глц',gla:'гла',gle:'гле'};
Object.setPrototypeOf(codes,null);
function russian(name:string){
 return name.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[a-z]+/g,word=>spoken[word]?.[0]||codes[word]||word
  .replace(/sch/g,'ш').replace(/sh/g,'ш').replace(/ch/g,'ч').replace(/zh/g,'ж').replace(/ph/g,'ф').replace(/th/g,'т').replace(/ck/g,'к').replace(/c(?=[iey])/g,'с').replace(/[a-z]/g,c=>ru[c]));
}
export function inventorySpellings(model:string):string[]{
 const base=(Object.hasOwn(pinyinNames,model)?pinyinNames[model]:model)
  .replace(/π/g,'Pi').replace(/[°º]/g,'').replace(/·/g,' ')
  .normalize('NFKD').replace(/\p{M}/gu,'').replace(/ +/g,' ');
 if(/^#\d+$/.test(model))return ['номер '+model.slice(1),'number '+model.slice(1)];
 const key=base.toLowerCase(),aliases=new Set<string>([base,russian(base)]);
 if(model.includes('+')){
  aliases.add(base.replace(/\+/g,' Plus'));
  aliases.add(russian(base.replace(/\+/g,' плюс')));
 }
 for(const token of new Set([key,...key.split(/[^a-z0-9-]+/),...key.match(/[a-z]+/g)||[]])){
  for(const variant of [...(spoken[token]||[]),...(codes[token]?[codes[token]]:[])]){
   aliases.add(key.replace(token,variant));
   aliases.add(russian(key.replace(token,variant)));
  }
 }
 if(/[一-龥]/.test(model)){
  const latin=model.replace(/[一-龥]+/g,' ').trim();
  if(/[a-z]/i.test(latin)){aliases.add(latin);aliases.add(russian(latin));}
 }
 aliases.delete(model);aliases.delete('');
 return [...aliases];
}
