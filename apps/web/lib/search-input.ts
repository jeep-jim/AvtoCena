const en="qwertyuiop[]asdfghjkl;'zxcvbnm,.", ru="йцукенгшщзхъфывапролджэячсмитьбю";
export function alternateLayout(value:string){
 const s=value.toLowerCase();
 const [from,to]=/[а-яё]/.test(s)?[ru,en]:[en,ru];
 return Array.from(s,c=>to[from.indexOf(c)]??c).join('');
}
export function nearWord(a:string,b:string,strict=false){
 if(a.length<4||a.length>60||/\d/.test(a+b))return false;
 const max=!strict&&a.length>=7?2:1;
 if(Math.abs(a.length-b.length)>max)return false;
 let row=Array.from({length:b.length+1},(_,i)=>i),older=row;
 for(let i=1;i<=a.length;i++){
  const next=[i];
  for(let j=1;j<=b.length;j++){
   next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a[i-1]!==b[j-1]));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])next[j]=Math.min(next[j],older[j-2]+1);
  }
  if(Math.min(...next)>max)return false;
  older=row;row=next;
 }
 return row[b.length]<=max;
}
