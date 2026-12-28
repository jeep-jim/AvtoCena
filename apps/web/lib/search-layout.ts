const en="qwertyuiop[]asdfghjkl;'zxcvbnm,." , ru="йцукенгшщзхъфывапролджэячсмитьбю";
export function swapKeys(value:string){
 const s=value.toLowerCase(), [from,to]=/[а-яё]/.test(s)?[ru,en]:[en,ru];
 return Array.from(s,c=>from.includes(c)?to[from.indexOf(c)]:c).join('');
}
const table=Object.fromEntries(Array.from('абвгдеёжзийклмнопрстуфхцчшщъыьэюя').map((c,i)=>[c,'a b v g d e e zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya'.split(' ')[i]]));
export function latinName(s:string){
 return s.toLowerCase().replace(/[а-яё]/g,c=>table[c]==='-'?'':table[c]).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
export function nearPrefix(name:string,q:string){
 if(q.length<4||q.length>80||/\d/.test(q)||name.length<q.length-1)return false;
 let i=0;while(i<q.length&&name[i]===q[i])i++;
 return i===q.length||name.startsWith(q.slice(i+1),i+1)||name.startsWith(q.slice(i+1),i)||name.startsWith(q.slice(i),i+1)||
  (q[i+1]===name[i]&&q[i]===name[i+1]&&name.startsWith(q.slice(i+2),i+2));
}
