import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

// Release B493 rolled back and already removed this exact image.
// Re-read its PLAN with the validator that produced the removal receipt.
// Never use the historical validator for installation or removal.
export function priorRemovalB493(witness, intent) {
  return witness === '8e43194fbdb2e11dba7ef791e41c0d865ca11b8cc897e836cc80552167c1bad4'
    && intent?.status === 'aborted' && intent.transition === 'code-update'
    && intent.resolution?.kind === 'rolled_back'
    && intent.candidate?.runtimeSha === 'b493a575093ab7ade1dafb6022cecd8853879e02'
    && intent.candidate?.imageId === 'sha256:fee9b37b61acf048ef465167263eb03c20b6a4858ad4ee35df7ec424623ce2ad';
}

export async function verificationRootB493(root, directory) {
  const raw = await fs.readFile(path.join(root, 'scripts/catalog-next/history/release-b493-host.py'));
  const id = createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
  if (id !== 'dbd8b2e67bb39dc60d5e8db041fa861a0ff7a62f' || raw.length !== 2758151)
    throw Error('china_daily_release_history_integrity');
  const isolated = path.join(directory, 'historyB493');
  await fs.mkdir(path.join(isolated, 'scripts/catalog-next'), {recursive:true});
  await fs.mkdir(path.join(isolated, 'docs/operations'), {recursive:true});
  await fs.writeFile(path.join(isolated, 'scripts/catalog-next/release-host.py'), raw, {flag:'wx',mode:0o600});
  const known = 'docs/operations/regcloud-staging-known-hosts';
  await fs.copyFile(path.join(root, known), path.join(isolated, known));
  return isolated;
}

