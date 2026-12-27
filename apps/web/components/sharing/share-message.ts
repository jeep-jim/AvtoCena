export function shareMessage(title:string,url:string) {
  return title.trim()+'\n'+url;
}

// Preserve copying a selected part of the URL. A full selection matches the Copy button.
export function copyShareField(event:React.ClipboardEvent<HTMLInputElement>,title:string) {
  const field=event.currentTarget;
  if(field.selectionStart!==0 || field.selectionEnd!==field.value.length || !event.clipboardData)return false;
  event.clipboardData.setData('text/plain',shareMessage(title,field.value));
  event.preventDefault();
  return true;
}
