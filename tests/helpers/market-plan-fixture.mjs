import {writeFile} from 'node:fs/promises';
import path from 'node:path';

// Replay a historical rollout across every independent data reader in a temporary checkout.
export async function writeMarketPlans(webPlan,bytes) {
  const dir=path.join(path.dirname(webPlan),'data-serving');
  await Promise.all(['china','korea','uae','green','georgia','europe'].map(
    market=>writeFile(path.join(dir,market+'.json'),bytes)));
}
