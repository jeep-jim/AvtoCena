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
export function mercedesGFamilyMember(make:string,model:string,query:string){
 return isMercedesGFamily(make,query)&&/^(?:mercedes[\s-]+(?:benz|amg)[\s-]+)?(?:amg[\s-]+)?g[\s-]*(?:class|klasse|\d{2,3}(?:d|e|amg)?)(?:$|[\s-])/i.test(model.trim());
}
