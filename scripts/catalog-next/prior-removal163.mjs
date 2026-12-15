import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

// Release 163 rolled back and already removed this exact image.
// Re-read its PLAN with the validator that produced the removal receipt.
// Never use the historical validator for installation or removal.
export function priorRemoval163(witness, intent) {
  return witness === '3f5823aed8739bf6d745687ae7b7ece6ce75aca6bc229a194f4702535df4f98d'
    && intent?.status === 'aborted' && intent.transition === 'code-update'
    && intent.resolution?.kind === 'rolled_back'
    && intent.candidate?.runtimeSha === 'd0e857bc69feb20ae8e552f4cd8a72baf1be95c3'
    && intent.candidate?.imageId === 'sha256:deccde1f399e193cf523d624f8cc9fa1bbcc67ad5dd1829e313e35d3bf477298';
}

export async function verificationRoot163(root, directory) {
  const raw = await fs.readFile(path.join(root, 'scripts/catalog-next/history/release163-host.py'));
  const id = createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
  if (id !== '5ab50bf31f0e8083add5db36d06c56622de5cbeb' || raw.length !== 2437032)
    throw Error('china_daily_release_history_integrity');
  const isolated = path.join(directory, 'history163');
  await fs.mkdir(path.join(isolated, 'scripts/catalog-next'), {recursive:true});
  await fs.mkdir(path.join(isolated, 'docs/operations'), {recursive:true});
  await fs.writeFile(path.join(isolated, 'scripts/catalog-next/release-host.py'), raw, {flag:'wx',mode:0o600});
  const known = 'docs/operations/regcloud-staging-known-hosts';
  await fs.copyFile(path.join(root, known), path.join(isolated, known));
  return isolated;
}

export function requireAbsent163(value) {
  if (value?.kind !== 'china-terminal-app-image-cleanup-v1' || value.completed !== true ||
      value.status !== 'already_absent' || value.reason !== 'already_absent' ||
      value.uncertain !== false || value.imagesRemoved !== 0)
    throw Error('china_daily_release_history_absence');
}
