import {isJapanChassisReliabilityFamilyProfile as isJapanChassisReliabilityProfile} from './selection-usability-code-scope.mjs';

const need=(value,code)=>{if(!value)throw Error('japan_chassis_reliability_fixture_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,expected)=>object(value)&&Object.keys(value).length===expected.length
  &&expected.every(key=>Object.hasOwn(value,key));
const empty=value=>Array.isArray(value)&&value.length===0;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const stamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  &&Number.isFinite(Date.parse(value))&&new Date(Date.parse(value)).toISOString()===value;

export const JAPAN_CHASSIS_RELIABILITY_FIXTURES=Object.freeze({
  chassisReliability:Object.freeze({file:'artifacts/japan-chassis-reliability/results.json',
    contract:'japan-chassis-reliability-browser-v1',caseCount:12,screenshotCount:4}),
});
export const JAPAN_CHASSIS_RELIABILITY_CASES=Object.freeze({
  'visible-card-fallback':Object.freeze(['actualCardCodeSelectable','noSourceReadOnCardMount','refusalKeepsKnownCode','partialLabel','cityPreserved']),
  'delayed-directory':Object.freeze(['validReplyBeyondTwelveSecondsAccepted','knownCodeAvailableWhileLoading','oneDirectoryRead','pendingReopenReusesRequest']),
  'scope-and-unmount':Object.freeze(['oldModelCodeAbsent','currentModelCodePresent','unmountedCardsRemoved','noCrossModelFallback']),
  'source-and-age':Object.freeze(['japanAuctionOnly','otherMakeExcluded','otherModelExcluded','expiredExcluded','futureExcluded']),
  'retry-and-full-metadata':Object.freeze(['explicitRetryReadsAgain','completeDirectoryAddsCodes','partialNoticeClears','exactCodeApplied']),
  'partial-no-false-empty':Object.freeze(['partialNotDeclaredEmpty','manualEntryRetained','noInventedCode']),
});

export function checkedJapanChassisReliabilityFixture(report,plan){
  need(isJapanChassisReliabilityProfile(plan),'scope');
  need(keys(report,['version','kind','passed','source','workingTreeClean','startedAt','finishedAt','cases','screenshots',
    'pageErrors','externalRequests','chassisRequests','routerTransport','chassisTransport','cardTransport','liveSupplierTested'])
    &&report.version===1&&report.kind==='japan-chassis-reliability-browser-v1'&&report.passed===true&&report.workingTreeClean===true
    &&keys(report.source,['runtimeSha','runtimeTreeSha'])&&report.source.runtimeSha===plan.runtimeSha&&report.source.runtimeTreeSha===plan.runtimeTree
    &&stamp(report.startedAt)&&stamp(report.finishedAt)&&Date.parse(report.finishedAt)>=Date.parse(report.startedAt)
    &&empty(report.pageErrors)&&empty(report.externalRequests),'report');
  need(report.routerTransport==='fixture'&&report.chassisTransport==='fixture-source-codes'
    &&report.cardTransport==='actual-catalog-card-with-fixture-offers'&&report.liveSupplierTested===false,'transport');
  const remaining=new Map([390,1440].flatMap(width=>Object.entries(JAPAN_CHASSIS_RELIABILITY_CASES)
    .map(([name,checks])=>[name+'-'+width,{width,checks}])));
  need(Array.isArray(report.cases)&&report.cases.length===remaining.size&&remaining.size===12,'matrix');
  for(const row of report.cases){
    const expected=remaining.get(row?.id);
    need(expected&&remaining.delete(row.id)&&keys(row,['id','width','checks'])&&row.width===expected.width
      &&keys(row.checks,expected.checks)&&expected.checks.every(key=>row.checks[key]===true),'checks');
  }
  need(remaining.size===0,'matrix');
  const modes=['fail','hold','retry','partial'];
  need(Array.isArray(report.chassisRequests)&&report.chassisRequests.length>0&&report.chassisRequests.length<=32,'requests');
  for(const row of report.chassisRequests)need(keys(row,['width','market','make','model','mode'])
    &&[390,1440].includes(row.width)&&row.market==='japan'&&row.make==='Honda'
    &&['FIT','N BOX'].includes(row.model)&&modes.includes(row.mode),'request_scope');
  for(const width of [390,1440]){
    need(modes.every(mode=>report.chassisRequests.some(row=>row.width===width&&row.mode===mode))
      &&['FIT','N BOX'].every(model=>report.chassisRequests.some(row=>row.width===width&&row.model===model)),'request_matrix');
  }
  const screenshots=new Map([390,1440].flatMap(width=>['fallback','ready'].map(name=>[name+'-'+width+'.png',width])));
  need(Array.isArray(report.screenshots)&&report.screenshots.length===screenshots.size,'screenshots');
  for(const row of report.screenshots){
    const width=screenshots.get(row?.path);
    need(width&&screenshots.delete(row.path)&&keys(row,['path','width','height','sha256','bytes'])
      &&row.width===width&&row.height===1000&&digest(row.sha256)&&Number.isSafeInteger(row.bytes)
      &&row.bytes>=24&&row.bytes<=32*1024**2,'screenshot');
  }
  need(screenshots.size===0,'screenshots');
  return report;
}
