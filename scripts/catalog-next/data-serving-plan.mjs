import {open,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const checkout = fileURLToPath(new URL('../../',import.meta.url));
const supported = new Set(['china','korea','europe','uae','georgia','green']);

// A web candidate can be incomplete for hours. Data jobs use the last reviewed
// compatibility chain for their own market, never a pending web release.
export async function readDataServingPlan(root,market) {
  if (!supported.has(market)) throw Error('unknown_data_market');
  const base=path.resolve(root,'.github/operations/catalog-next');
  const directory=path.join(base,'data-serving');
  let info;
  try { info=await lstat(directory); }
  catch(error) {
    // Standalone historical archives predate per-market plans. The running
    // checkout must fail closed even when its whole directory is missing.
    if(error.code!=='ENOENT'||path.resolve(root)===path.resolve(checkout))throw error;
  }
  if(info && !info.isDirectory())throw Error('invalid_data_serving_directory');
  const file=info?path.join(directory,market+'.json'):path.join(base,'china-code-serving-plan.json');
  const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const stat=await handle.stat();
    if(!stat.isFile()||!stat.size||stat.size>1024*1024)throw Error('invalid_data_serving_file');
    const plan=JSON.parse(await handle.readFile('utf8'));
    if(info && (!plan || plan.version!==1 || !/^[a-f0-9]{40}$/.test(plan.runtimeSha)))
      throw Error('invalid_data_serving_plan');
    return plan;
  } finally { await handle.close(); }
}
