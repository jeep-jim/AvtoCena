import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HISTORY_COUNT_TIMEOUT=/page\.waitForFunction: Timeout 5000ms exceeded\.[\s\S]*japan-drive-count\.mjs:161:10/;

const sha256=value=>createHash('sha256').update(value).digest('hex');
const canonical=value=>JSON.stringify(value,null,2)+'\n';

export function japanDriveCountRetryReason(report){
 if(!report||report.version!==1||report.kind!=='japan-drive-count-browser-v1'||report.passed!==false)return null;
 if(report.externalRequests!==0||report.unexpectedRequests!==0||!Array.isArray(report.cases)||!Array.isArray(report.screenshots))return null;
 if(report.cases.length!==3||report.screenshots.length!==0)return null;
 if(typeof report.error!=='string'||!HISTORY_COUNT_TIMEOUT.test(report.error))return null;
 return 'history_count_poll_timeout';
}

export function japanDriveCountRetryEvidence(firstRaw,secondRaw,reason,secondStatus){
 const first=JSON.parse(firstRaw),second=JSON.parse(secondRaw);
 return {
  version:1,kind:'japan-drive-count-browser-retry-v1',attempts:2,reason,
  first:{passed:first.passed===true,cases:Array.isArray(first.cases)?first.cases.length:null,externalRequests:first.externalRequests,unexpectedRequests:first.unexpectedRequests,sha256:sha256(firstRaw)},
  second:{passed:second.passed===true,cases:Array.isArray(second.cases)?second.cases.length:null,externalRequests:second.externalRequests,unexpectedRequests:second.unexpectedRequests,sha256:sha256(secondRaw),status:secondStatus},
 };
}

export function runJapanDriveCountBrowser({runtimeRoot=process.env.JAPAN_DRIVE_COUNT_RUNTIME_ROOT,environment=process.env,runner=spawnSync}={}){
 if(!runtimeRoot)throw Error('japan_drive_count_runtime_root_required');
 const reportPath=path.join(runtimeRoot,'artifacts/japan-drive-count/report.json');
 const attemptPath=path.join(runtimeRoot,'artifacts/japan-drive-count/report-attempt-1.json');
 const evidencePath=path.join(runtimeRoot,'artifacts/japan-drive-count/retry-evidence.json');
 const run=()=>runner(process.execPath,['--import','tsx','tests/browser/japan-drive-count.mjs'],{cwd:runtimeRoot,env:environment,stdio:'inherit'});
 const first=run();
 if(first.status===0)return 0;
 const firstRaw=fs.readFileSync(reportPath,'utf8'),firstReport=JSON.parse(firstRaw);
 const reason=japanDriveCountRetryReason(firstReport);
 if(!reason)return first.status??1;
 fs.copyFileSync(reportPath,attemptPath);
 const second=run();
 const secondRaw=fs.readFileSync(reportPath,'utf8');
 fs.writeFileSync(evidencePath,canonical(japanDriveCountRetryEvidence(firstRaw,secondRaw,reason,second.status??1)),{flag:'wx'});
 return second.status??1;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=runJapanDriveCountBrowser();
