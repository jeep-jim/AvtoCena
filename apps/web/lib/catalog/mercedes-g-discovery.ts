// Model picker and saved inventory discovery only. A directory alias such as
// "G 450 d" does not establish a badge on any other member of the G family.
const family=/^g[\s-]*(?:class|klasse)$/i;
const badge=/^g[\s-]*\d{2,3}(?:[\s-]*(?:d|e|amg))?$/i;
export function isMercedesGFamily(make:string,model:string){
 return /^mercedes(?:[\s-]+(?:benz|amg))?$/i.test(make.trim())&&family.test(model.trim());
}
export function isMercedesGBadge(query:string){
 return badge.test(query.trim());
}

// Only explicit series queries use this path. Preserve badge and trim searches.
const cyrillic:Record<string,string>={а:'a',б:'b',в:'v',с:'c',е:'e',г:'g',к:'k',м:'m',р:'r',эс:'s',си:'c',джи:'g',х:'x'};
function series(value:string){
 const key=value.toLowerCase();
 return cyrillic[key]||key;
}
export function mercedesSeries(make:string,query:string){
 if(!/^(?:mercedes|мерседес)(?:[\s-]*(?:benz|amg|бенц))?$/i.test(make.trim()))return '';
 const match=/^([abcegmrsvxабвсегмрх]|эс|си|джи)[\s–—-]*(?:class|klasse|класс)?$/i.exec(query.trim());
 return match?series(match[1]):'';
}
export function matchesMercedesSeries(model:string,requested:string){
 const name=model.trim().replace(/^mercedes(?:[\s-]+(?:benz|amg))?[\s-]+/i,'').replace(/^amg[\s-]+/i,'');
 const match=/^([a-zа-я])(?:$|[\s–—-]*(?:class|klasse|класс|\d{2,3}(?:d|e|l|de|amg)?)(?=$|[\s–—-]))/i.exec(name);
 return !!match&&series(match[1])===requested;
}
