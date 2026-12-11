/** Machine-readable node:test results. Test stdout and durations do not become
 * release evidence; only runner-produced cases and its terminal summary do. */
export default async function* report(source){
 for await(const event of source){
  if(event.type==='test:pass'||event.type==='test:fail'){
   const d=event.data;
   yield JSON.stringify({type:event.type,file:d.file,name:d.name,nesting:d.nesting,
    caseType:d.details?.type??'test',skip:d.skip??false,todo:d.todo??false})+'\n';
  }else if(event.type==='test:summary'&&event.data.file===undefined){
   yield JSON.stringify({type:event.type,success:event.data.success,counts:event.data.counts})+'\n';
  }
 }
}
