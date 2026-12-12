"""Build the additional release acceptance for the national AWD runtime only."""
from pathlib import Path
def sub(s,a,b):
    if s.count(a)!=1: raise ValueError((a,s.count(a)))
    return s.replace(a,b)

browser_helpers=r'''
// Only this pinned runtime emits a redacted national count. Reconcile the
// count endpoint with both LIST responses, the heading and the real tail.
// Previous scalar/census and unknown-count profiles keep their own predicates.
export const japanNationalLive=sha=>sha===JAPAN_NATIONAL_RUNTIME&&japanNationalBindingReady();
export function nationalSummaryMatches(summary,count){
 return scalarKeys(summary,['total','observedAt','stale','upperBound'])&&summary.stale===false&&summary.upperBound===false
  &&summary.total===count?.total&&summary.observedAt===count?.countSummary?.observedAt;
}
export function nationalCountPassed(count){
 if(!scalarKeys(count,['url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary','probes'])
  ||count.url!==japanDriveScalarCountApiUrl()||count.httpStatus!==200||count.mimeCategory!=='json'||!digest(count.bodySha256)
  ||!scalarDate(count.checkedAt)||!Number.isSafeInteger(count.total)||count.total<=48||Math.ceil(count.total/24)>1000000
  ||count.countIncomplete!==false||count.itemRows!==0||!Number.isInteger(count.probes)||count.probes<1||count.probes>12
  ||!nationalSummaryMatches(count.countSummary,count)||!scalarDate(count.countSummary.observedAt))return false;
 const age=Date.parse(count.checkedAt)-Date.parse(count.countSummary.observedAt);
 return age>=0&&age<1800000;
}
export function nationalHeadingPassed(row,count,rows){
 return object(row)&&nationalCountPassed(count)&&row.countStatus==='exact'
  &&row.marketTotal===String(count.total)&&row.sourceTotal===null&&row.countObservedAt===count.countSummary.observedAt
  &&row.countProof===null&&row.countQueryHash===null&&row.countLoadedRows===rows&&row.iconRows===rows
  &&row.lastPage===Math.ceil(count.total/24)&&digest(row.lastCursorSha256)
  &&typeof row.countLabel==='string'&&row.countLabel.replace(/\s+/gu,' ').trim()===String(count.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
}
function nationalReportPassed(report,binding){
 const count=report.nationalCount,last=report.lastPageCheck;
 if(!nationalCountPassed(count)||!scalarDate(report.checkedAt)||Date.parse(report.checkedAt)<Date.parse(count.checkedAt)
  ||Date.parse(report.checkedAt)-Date.parse(count.countSummary.observedAt)>=1800000
  ||binding.startedAt&&Date.parse(count.checkedAt)<Date.parse(binding.startedAt)
  ||report.apiRequests<6+count.probes||!object(last))return false;
 const remainder=1+(count.total-1)%24;
 return last.visited===true&&last.noMore===true&&last.rows===remainder&&last.uniqueRows===remainder
  &&last.disjoint===true&&digest(last.idsSha256)&&nationalHeadingPassed(last,count,remainder)
  &&last.lastPage===Math.ceil(count.total/24)&&last.lastCursorSha256===report.queries[0].lastCursorSha256
  &&report.browserObservations.every(row=>row.drive!=='awd'||row.lastCursorSha256===last.lastCursorSha256)
  &&report.continuation.lastCursorSha256===last.lastCursorSha256&&nationalSummaryMatches(report.continuation.countSummary,count);
}
'''
def browser(s):
    s=sub(s,"export function japanDrivePageFillLiveRuntime",browser_helpers+"export function japanDrivePageFillLiveRuntime")
    s=sub(s,"function japanDriveCountContinuationPassed(value,query,scalarCount=null)", "function japanDriveCountContinuationPassed(value,query,scalarCount=null,national=null)")
    s=sub(s,"&&value.cursorMatched===true&&value.total===null&&value.sourceScopeComplete===true","&&value.cursorMatched===true&&value.total===(national?national.total:null)&&value.sourceScopeComplete===true")
    s=sub(s,"&&(scalarCount?japanDriveScalarCountDomPassed(value,scalarCount,48)","&&(national?nationalHeadingPassed(value,national,48):scalarCount?japanDriveScalarCountDomPassed(value,scalarCount,48)")
    s=sub(s," const scalarCount=japanDriveScalarCountLiveRuntime(binding?.runtimeSha);"," const scalarCount=japanDriveScalarCountLiveRuntime(binding?.runtimeSha),national=japanNationalLive(binding?.runtimeSha);")
    s=sub(s,"&&row.sourceScopeComplete===true&&row.countSummary===null","&&row.sourceScopeComplete===true&&(national&&i===0?nationalSummaryMatches(row.countSummary,report.nationalCount):row.countSummary===null)")
    s=sub(s,"&&typeof row.hasMore==='boolean'&&row.total===null","&&typeof row.hasMore==='boolean'&&row.total===(national&&i===0?report.nationalCount.total:null)")
    s=sub(s,"&&(scalarCount&&drive==='awd'?japanDriveScalarCountDomPassed(row", "&&(national&&drive==='awd'?nationalHeadingPassed(row,report.nationalCount,query.rows)\n     :scalarCount&&drive==='awd'?japanDriveScalarCountDomPassed(row")
    s=sub(s,"report.queries[0],scalarCount?report.scalarCount:null))", "report.queries[0],scalarCount?report.scalarCount:null,national?report.nationalCount:null))\n  &&(!national||nationalReportPassed(report,binding))")
    s=sub(s,"report.elapsedMs<=180000&&Number.isFinite(Date.parse(report.checkedAt))","report.elapsedMs<=(national?580000:180000)&&Number.isFinite(Date.parse(report.checkedAt))")
    return s

host_helpers=r'''
def national_summary_matches(summary,count):
    return isinstance(summary,dict) and set(summary)=={'total','observedAt','stale','upperBound'} \
        and type(summary['total']) is int and summary['total']==count['total'] and summary['observedAt']==count['countSummary']['observedAt'] \
        and summary['stale'] is False and summary['upperBound'] is False


def national_count_passed(count,report):
    if not (isinstance(count,dict) and set(count)=={'url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary','probes'}
            and count['url']==japan_drive_scalar_count_url() and type(count['httpStatus']) is int and count['httpStatus']==200 and count['mimeCategory']=='json'
            and isinstance(count['bodySha256'],str) and re.fullmatch(r'[a-f0-9]{64}',count['bodySha256'])
            and type(count['total']) is int and 48<count['total']<=24000000 and type(count['itemRows']) is int and count['itemRows']==0
            and count['countIncomplete'] is False and type(count['probes']) is int and 1<=count['probes']<=12
            and type(report['apiRequests']) is int and report['apiRequests']>=6+count['probes']
            and national_summary_matches(count['countSummary'],count)):
        return False
    start=japan_drive_scalar_count_time(count['countSummary']['observedAt'])
    return start<=japan_drive_scalar_count_time(count['checkedAt'])<=japan_drive_scalar_count_time(report['checkedAt'])<start+1800000


def national_heading_passed(row,count,rows):
    return isinstance(row,dict) and row.get('countStatus')=='exact' and row.get('marketTotal')==str(count['total']) \
        and row['sourceTotal'] is None and row['countProof'] is None and row['countQueryHash'] is None \
        and row.get('countObservedAt')==count['countSummary']['observedAt'] \
        and type(row.get('countLoadedRows')) is int and row['countLoadedRows']==rows and type(row.get('iconRows')) is int and row['iconRows']==rows \
        and type(row.get('lastPage')) is int and row['lastPage']==(count['total']+23)//24 \
        and isinstance(row.get('lastCursorSha256'),str) and bool(re.fullmatch(r'[a-f0-9]{64}',row['lastCursorSha256'])) \
        and isinstance(row.get('countLabel'),str) and re.sub(r'\s+',' ',row['countLabel']).strip()==format(count['total'],',').replace(',',' ')


def national_last_page_passed(report,count):
    last=report['lastPageCheck']
    rows=1+(count['total']-1)%24
    return national_heading_passed(last,count,rows) and last['visited'] is True and last['noMore'] is True and last['disjoint'] is True \
        and type(last['rows']) is int and last['rows']==rows and type(last['uniqueRows']) is int and last['uniqueRows']==rows \
        and isinstance(last['idsSha256'],str) and bool(re.fullmatch(r'[a-f0-9]{64}',last['idsSha256'])) \
        and last['lastCursorSha256']==report['queries'][0]['lastCursorSha256']==report['continuation']['lastCursorSha256'] \
        and all(row['drive']!='awd' or row['lastCursorSha256']==last['lastCursorSha256'] for row in report['browserObservations']) \
        and national_summary_matches(report['continuation']['countSummary'],count)


'''
def host(s):
    pre,tail=s.split("def japan_drive_page_fill_live_passed(",1)
    section,post=tail.split("def japan_drive_catalog_url(drive):",1)
    section=sub(section,"        scalar_count=japan_drive_scalar_count_live(plan)", """        scalar_count=japan_drive_scalar_count_live(plan)
        national=japan_national_identity(plan)
        count=report.get('nationalCount') if national else None
        if national and not national_count_passed(count,report):return False""")
    if "if not ((japan_national_identity(plan)" not in section:
        section=sub(section,"if not ((catalog_identity_identity(plan)", "if not ((japan_national_identity(plan) or catalog_identity_identity(plan)")
    section=sub(section,"and 'countSummary' in row and row['countSummary'] is None) if count_fix", "and 'countSummary' in row\n                          and (national_summary_matches(row['countSummary'],count) if national and i==0 else row['countSummary'] is None)) if count_fix")
    section=sub(section,"and 'total' in row and row['total'] is None):return False", "and 'total' in row\n                    and ((type(row['total']) is int and row['total']==count['total']) if national and i==0 else row['total'] is None)):return False")
    section=sub(section,"and (japan_drive_scalar_count_dom_passed(row,", "and (national_heading_passed(row,count,query['rows']) if national and drive=='awd'\n                         else japan_drive_scalar_count_dom_passed(row,")
    section=sub(section,"report.get('scalarCount') if scalar_count else None)):return False", "report.get('scalarCount') if scalar_count else None,count)):return False\n        if national and not national_last_page_passed(report,count):return False")
    section=sub(section,"and 0 <= report['elapsedMs'] <= 180000","and 0 <= report['elapsedMs'] <= (580000 if national else 180000)")
    section=sub(section,"def japan_drive_count_continuation_passed(value,query,scalar_count=None):","def japan_drive_count_continuation_passed(value,query,scalar_count=None,national=None):")
    section=sub(section,"and 'total' in value and value['total'] is None", "and 'total' in value \\\n        and ((type(value['total']) is int and value['total']==national['total']) if national is not None else value['total'] is None)")
    section=sub(section,"and (japan_drive_scalar_count_dom_passed(value,", "and (national_heading_passed(value,national,48) if national is not None else japan_drive_scalar_count_dom_passed(value,")
    return pre+host_helpers+"def japan_drive_page_fill_live_passed("+section+"def japan_drive_catalog_url(drive):"+post
live_helpers=r'''
// The first ordinary LIST starts the work on the application's real request
// path. Subsequent probes read the redacted cache only. They cannot schedule
// another collection or trigger a retry after a refusal.
async function waitForNationalCount(read){
 for(let probes=1;probes<=12;probes++){
  if(probes>1)await new Promise(resolve=>setTimeout(resolve,40000));
  const result=await read(japanDriveScalarCountApiUrl(),(value,transport)=>{
   need(value?.ok===true&&Array.isArray(value.items)&&value.items.length===0,'national_api');
   if(value.total===null&&value.countSummary===null&&value.countIncomplete===true)return null;
   const count={url:japanDriveScalarCountApiUrl(),...transport,total:value.total,countSummary:value.countSummary,
    itemRows:value.items.length,countIncomplete:value.countIncomplete,checkedAt:new Date().toISOString(),probes};
   need(nationalCountPassed(count),'national_api');return count;
  });
  if(result)return result;
 }
 need(false,'national_unavailable');
}
function nationalLastCursor(value,count){
 const last=Math.ceil(count.total/24),nav=value.japanNavigation,token=nav?.cursors?.[last];
 need(value.total===count.total&&nationalSummaryMatches(value.countSummary,count)&&nav?.total===value.total
  &&nav.pageCount===last&&nav.cursors?.[value.page+1]===value.nextCursor
  &&typeof token==='string'&&/^j5\.[1-9]\d{0,6}\.0\.[1-9]\d{0,6}\.[a-f0-9]{64}\.-\.[a-f0-9]{64}$/.test(token)
  &&Number(token.split('.')[3])===last,'national_tail');
 return token;
}
'''
warm=r'''  if(national){
   phase='national_warm';
   const warm=await json(japanDriveApiUrl('awd',runtimeSha),value=>checkedJapanDriveSearch(value,'awd',{runtimeSha,warm:true}));
   phase='national_count';
   report.nationalCount=await waitForNationalCount(json);
   if(warm.total!==null)nationalLastCursor(warm,report.nationalCount);
  }
'''
heading=r'''  async function nationalHeading(list,rows){
   const count=report.nationalCount,lastPage=Math.ceil(count.total/24),first=selections.awd;
   const lastToken=nationalLastCursor(first,count);
   await page.waitForFunction(({rows,total,observedAt})=>{
    const node=document.querySelector('main.ac-ajes-catalog [data-japan-count-status]');
    return node?.getAttribute('data-japan-count-status')==='exact'&&node.getAttribute('data-japan-loaded-count')===String(rows)
     &&node.getAttribute('data-japan-count-observed-at')===observedAt
     &&node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')===String(total);
   },{rows,total:count.total,observedAt:count.countSummary.observedAt},{timeout:Math.min(20000,Math.max(1,deadline-Date.now()))});
   const link=list.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"]');
   await link.waitFor({state:'visible'});
   const finalUrl=new URL(await link.getAttribute('href'),ORIGIN);
   need(japanDriveFilterUrlMatches(finalUrl,'awd',{page:lastPage,runtimeSha})
    &&finalUrl.searchParams.getAll('after').length===1&&finalUrl.searchParams.get('after')===lastToken
    &&await link.innerText()===String(lastPage)&&await list.getAttribute('data-catalog-total')===String(count.total)
    &&await list.getAttribute('data-catalog-incomplete')==='false','national_link');
   const label=page.locator('main.ac-ajes-catalog [data-japan-count-label]').first();
   await label.waitFor({state:'visible'});
   return {lastPage,lastCursorSha256:hash(lastToken)};
  }
'''
tailcheck=r'''   if(national){
    phase='national_tail';
    const n=report.nationalCount.total,lastPage=Math.ceil(n/24),tailRows=1+(n-1)%24;
    const last=list.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"]');
    const token=nationalLastCursor(next,report.nationalCount);
    need(token===nationalLastCursor(selections.awd,report.nationalCount),'national_tail_changed');
    const target=url=>japanDriveFilterUrlMatches(url,'awd',{page:lastPage,runtimeSha})&&url.searchParams.get('after')===token;
    await Promise.all([page.waitForURL(target,{timeout:Math.min(90000,Math.max(1,deadline-Date.now()))}),last.click()]);
    const finalList=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count="'+tailRows+'"]');
    await finalList.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"][aria-current="page"]').waitFor({state:'visible'});
    await checkSsrRefusal({page:lastPage,after:token});
    const finalCount=await countAndIcons(finalList,'awd',tailRows);
    const hrefs=await finalList.locator('article.ac-catalog-card').evaluateAll(cards=>cards.map(card=>card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
    const tailIds=hrefs.map(href=>{
     const id=/\/cars\/offer\/(ajes-[a-z0-9]+-[a-zA-Z0-9_-]+)(?:[/?#]|$)/.exec(href||'')?.[1];
     need(id&&checkedJapanSharedLinksCardHref(href,id,{expectedCity:CITY})===id,'national_tail_identity');
     return id;
    });
    need(tailIds.length===tailRows&&new Set(tailIds).size===tailRows&&tailIds.every(id=>!actual.includes(id))
     &&await finalList.locator('a.ac-catalog-more,nav.ac-pagination a[aria-label="Следующая страница"]').count()===0
     &&await finalList.locator('nav.ac-pagination a[aria-label="Предыдущая страница"]').count()===1
     &&pageErrors===0,'national_tail_rows');
    report.lastPageCheck={visited:true,noMore:true,rows:tailRows,uniqueRows:new Set(tailIds).size,disjoint:true,idsSha256:hash(JSON.stringify(tailIds)),...finalCount};
   }
'''
def live(s):
    s=sub(s,"import {JAPAN_DRIVE_LIVE_FLAGS,","import {japanNationalLive,nationalSummaryMatches,nationalCountPassed,nationalHeadingPassed,JAPAN_DRIVE_LIVE_FLAGS,")
    s=sub(s,"export function checkedJapanDriveSearch(value,drive,{runtimeSha,page=1}={}){",live_helpers+"export function checkedJapanDriveSearch(value,drive,{runtimeSha,page=1,nationalCount,warm=false}={}){")
    s=sub(s," need(value.total===null&&(japanDriveCountLiveRuntime(runtimeSha)", """ if(japanNationalLive(runtimeSha)&&drive==='awd'){
  need(value.sourceScopeComplete===true,'national_scope');
  if(warm)need(value.total===null?value.countSummary===null:Number.isSafeInteger(value.total)&&value.total>48,'national_warm');
  else{need(nationalCountPassed(nationalCount),'national_count');nationalLastCursor(value,nationalCount);}
 }else need(value.total===null&&(japanDriveCountLiveRuntime(runtimeSha)""")
    s=sub(s,"const scalarCount=japanDriveScalarCountLiveRuntime(runtimeSha)&&relative===", "const scalarCount=(japanDriveScalarCountLiveRuntime(runtimeSha)||japanNationalLive(runtimeSha))&&relative===")
    s=sub(s,"const started=Date.now(),deadline=started+180000,runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;", """const runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE,national=japanNationalLive(runtimeSha);
 const started=Date.now(),budget=national?580000:180000,deadline=started+budget;""")
    s=sub(s,"},180000);timer.unref();","},budget);timer.unref();")
    s=sub(s,"  for(const drive of ['awd','fwd']){phase=drive+'_api';", warm+"  for(const drive of ['awd','fwd']){phase=drive+'_api';")
    s=sub(s,"checkedJapanDriveSearch(value,drive,{runtimeSha}));selections", "checkedJapanDriveSearch(value,drive,{runtimeSha,nationalCount:report.nationalCount}));selections")
    s=sub(s,"sourceScopeComplete:true,countSummary:null}:{sourceState:'source_incomplete'", """sourceScopeComplete:true,countSummary:value.countSummary,
      ...(national&&drive==='awd'?{lastCursorSha256:hash(nationalLastCursor(value,report.nationalCount))}:{})}:{sourceState:'source_incomplete'""")
    s=sub(s,'async function checkSsrRefusal(){','async function checkSsrRefusal(expected={page:1}){')
    s=sub(s,'japanSsrPageReadEvidence(raw,{page:1});','japanSsrPageReadEvidence(raw,expected);')
    s=sub(s,"   need(!sourceRefused,'visitor_restricted');\n  }", """   need(!sourceRefused,'visitor_restricted');
   if(expected.after)need(evidence.bindingMatched&&evidence.status==='recorded'&&!evidence.limited&&evidence.receipts.length>0
    &&evidence.receipts.length<=8&&evidence.receipts.every(r=>r.kind==='list'&&r.table==='stats'&&r.pageSize===48&&r.outcome==='fresh'),'national_tail_receipts');
  }""")
    s=sub(s,"observePhaseTiming:pageFill&&relative","observePhaseTiming:pageFill&&phase!=='national_warm'&&relative")
    s=sub(s,"  async function countAndIcons(list,drive,rows){",heading+"  async function countAndIcons(list,drive,rows){")
    s=sub(s,"   const exact=scalarCount&&drive==='awd';if(exact)await waitForScalarCount(rows);", """   const exact=(national||scalarCount)&&drive==='awd';
   const tail=exact&&national?await nationalHeading(list,rows):null;
   if(exact&&!national)await waitForScalarCount(rows);""")
    s=sub(s,"   need(exact?japanDriveScalarCountDomPassed(observation,report.scalarCount,rows)", "   if(!tail)need(exact?japanDriveScalarCountDomPassed(observation,report.scalarCount,rows)")
    s=sub(s,"   need(iconRows===rows,'drive_icons');return {...observation,iconRows};","""   need(iconRows===rows,'drive_icons');
   const result={...observation,...tail,iconRows};
   if(tail)need(nationalHeadingPassed(result,report.nationalCount,rows),'national_heading');
   return result;""")
    s=sub(s,"   if(scalarCount&&drive==='awd')await waitForScalarCount(hrefs.length);","   if(scalarCount&&drive==='awd')await waitForScalarCount(hrefs.length);\n   if(national&&drive==='awd')await nationalHeading(list,hrefs.length);")
    s=s.replace("scalarCount&&drive==='awd'?status==='exact'","(national||scalarCount)&&drive==='awd'?status==='exact'")
    s=sub(s,"checkedJapanDriveSearch(JSON.parse(raw),'awd',{runtimeSha,page:2})", "checkedJapanDriveSearch(JSON.parse(raw),'awd',{runtimeSha,page:2,nationalCount:report.nationalCount})")
    s=sub(s,"cursorMatched:true,total:null,sourceScopeComplete:true,...driveCount","cursorMatched:true,total:next.total,...(national?{countSummary:next.countSummary}:{}),sourceScopeComplete:true,...driveCount")
    s=sub(s,"   if(pageFill)report.bottomRowGeometry.push(await recordJapanDriveBottomRow(page,1280,48));","   if(pageFill)report.bottomRowGeometry.push(await recordJapanDriveBottomRow(page,1280,48));\n"+tailcheck.strip('\n'))
    return s

def transform(name,text):
    return {'japan-drive-live.mjs':live,'japan-drive-code-browser.mjs':browser,'release-host.py':host}.get(name,lambda s:s)(text)

if __name__=='__main__':
    src=Path('/tmp/avdeploy/src/scripts/catalog-next')
    out=Path('/tmp/avbrowser/proof')
    out.mkdir(exist_ok=True)
    for f in ['release-host.py','japan-drive-live.mjs','japan-drive-code-browser.mjs']:
        body=transform(f,(src/f).read_text())
        (out/f).write_text(body)
