const need=(value,code)=>{if(!value)throw Error('georgia_source_replay_'+code);};
export const GEORGIA_SOURCE_REPLAY_WINDOW=4;

/** Overlap only private immutable reads. The caller still validates every
 * receipt, raw hash and pagination transition in its original order before
 * exposing rows. Each pass starts a new window; no bytes cross replay passes.
 * Four response pairs bound the in-flight/read-ahead buffers, not the source
 * size or number of pages. There is no supplier or mutation capability here. */
export async function* readGeorgiaSourceResponses({root,route,references,read}={}){
  const scope=typeof root==='string'&&/^catalog\/market-rebuild\/v1\/georgia\/runs\/[1-9]\d*\/[1-9]\d*\/source\/providers\/(autopapa_georgia_open|myauto_georgia_list)\/$/.exec(root);
  need(scope&&route===(scope[1]==='autopapa_georgia_open'?'autopapa-list':'myauto-list')
    &&Array.isArray(references)&&references.length>0&&typeof read==='function','scope');
  const keys=sequence=>[root+'response-receipts/'+route+'/'+sequence+'.json',root+'raw/'+route+'/'+sequence+'.bin'];
  // Validate every physical reference before issuing any speculative read.
  for(const [index,reference]of references.entries())need(reference?.sequence===index+1
    &&reference.receipt?.key===keys(index+1)[0],'reference');
  const pending=new Map();let next=0,failed=false,current=null;
  const fill=()=>{
    while(!failed&&next<references.length&&pending.size<GEORGIA_SOURCE_REPLAY_WINDOW){
      const index=next++,names=keys(index+1);
      const result=Promise.allSettled(names.map(name=>Promise.resolve().then(()=>read(name)).catch(error=>{
        failed=true;throw error;
      }))).then(results=>{
        const rejected=results.find(row=>row.status==='rejected');
        if(rejected){failed=true;return {ok:false,error:rejected.reason};}
        return {ok:true,names,values:results.map(row=>row.value)};
      });
      pending.set(index,result);
    }
  };
  try{
    fill();
    for(const [index,reference]of references.entries()){
      const result=await pending.get(index);pending.delete(index);
      need(result,'window');if(!result.ok)throw result.error;current=result;
      const used=new Set();
      yield {index,reference,read:async name=>{
        const position=result.names.indexOf(name);
        need(position>=0&&!used.has(name)&&result.values!==null,'read_scope');
        used.add(name);return result.values[position];
      }};
      need(used.size===2,'incomplete_pair');
      result.values=null;current=null;fill();
    }
  }finally{
    // A failing or cancelled consumer cannot start another read. Settle the
    // already bounded read window so no rejection or background task escapes.
    failed=true;if(current)current.values=null;
    await Promise.allSettled([...pending.values()]);pending.clear();
  }
}
