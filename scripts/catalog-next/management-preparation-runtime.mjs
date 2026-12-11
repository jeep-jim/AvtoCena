import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {JAPAN_DRIVE_COMPLETE_MODE,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,
  JAPAN_DRIVE_COMPLETE_CODE_PATHS,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_COMPLETE_PRICING_DIFF,JAPAN_DRIVE_COMPLETE_PRICING_FILES,
  isJapanDriveCompleteProfile,japanDriveCompleteReleaseBindingReady,
  verifyJapanDriveCompletePricingProjection} from './japan-drive-complete-code-scope.mjs';

const execute = promisify(execFile);
const need = (value,code) => { if (!value) throw Error('management_preparation_' + code); };
const same = (left,right) => JSON.stringify(left) === JSON.stringify(right);
const scope = plan => plan?.version === 1 && Object.hasOwn(plan,'minimumYear')
  && plan.minimumYear === ({china:2014,europe:null,korea:2015,uae:null})[plan.market]
  && (plan.market === 'china' || plan.intervalHours === 48)
  && same(plan.encyclopedia,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.encyclopedia);
const historical = Object.freeze({
  china: [['64c6338e0db23c8999096bceefbf113c0136fe15','d2fc1f171316bfb0dc76f09e90409d4d7336f6b3']],
  europe: [['d507e2cf1b5821d47497023e79150a45ea57a8af','0fa80e3bf6d2f17fdd519865a052a0434d705d81']],
  korea: [['a2305966a5144be2aa3410a3826520bc63b785d4','947dad15da4855adca29bf1f51def9a2024992c7']],
  uae: [['1d5bb7455c162a65bf06e1b20f392122badfad66','7cd6380a11f4daf812974b06b44cc3aa0cb81248'],
    ['782f8ad661f1f2ba383231acf6600a404f5340f8','70288738b33335f8b4bf94f39580b06f24aa116a']],
});
const ready = () => JAPAN_DRIVE_COMPLETE_MODE === 'knowledge-only' && japanDriveCompleteReleaseBindingReady();
export const isManagementPreparationRuntime = runtimeSha => ready() && runtimeSha === JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha;
const prior = plan => historical[plan?.market]?.some(([sha,tree]) => plan.runtimeSha === sha && plan.runtimeTree === tree);
const reviewedServingPlan = () => {
  const proof = JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF;
  return {...JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
    ...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].map(key => [key,proof[key]])),
    runtimeFiles:[...JAPAN_DRIVE_COMPLETE_CODE_PATHS],pricingToServingDiffSha256:JAPAN_DRIVE_COMPLETE_PRICING_DIFF,
    pricingToServingFiles:[...JAPAN_DRIVE_COMPLETE_PRICING_FILES]};
};

/** The historical serving plan still describes the accepted generation. This
 * additional plan describes only a future producer, and never rewrites a saved
 * generation, source reference, image receipt or code-only release lineage. */
export function managementPreparationPlan(plan,servingPlan) {
  if (!ready() || !isJapanDriveCompleteProfile(servingPlan)) return plan;
  need(prior(plan) && scope(plan),'historical_plan');
  const proof = JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF;
  return {...plan,
    ...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].map(key => [key,proof[key]])),
    runtimeFiles:[...JAPAN_DRIVE_COMPLETE_CODE_PATHS],
    preparationBinding:{version:1,kind:'management-knowledge-preparation-v1',
      historicalRuntimeSha:plan.runtimeSha,historicalRuntimeTree:plan.runtimeTree,
      servingRuntimeSha:proof.runtimeSha,reviewedManifestSha256:proof.manifestSha256}};
}

export function isManagementPreparationPlan(plan) {
  const proof = JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF, binding = plan?.preparationBinding;
  return ready() && historical[plan?.market] !== undefined && scope(plan)
    && ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(key => plan[key] === proof[key])
    && same(plan.runtimeFiles,JAPAN_DRIVE_COMPLETE_CODE_PATHS)
    && binding?.version === 1 && binding.kind === 'management-knowledge-preparation-v1'
    && same(Object.keys(binding).sort(),['historicalRuntimeSha','historicalRuntimeTree','kind','reviewedManifestSha256','servingRuntimeSha','version'])
    && prior({market:plan.market,runtimeSha:binding.historicalRuntimeSha,runtimeTree:binding.historicalRuntimeTree})
    && binding.servingRuntimeSha === proof.runtimeSha && binding.reviewedManifestSha256 === proof.manifestSha256;
}

/** A checked, actually running successor enables the producer. Merely checking
 * out a candidate or changing a controller plan does not enable new batches. */
export function selectManagementPreparationPlan(plan,servingPlan,observedRuntimeSha) {
  const candidate = managementPreparationPlan(plan,servingPlan);
  return candidate !== plan && candidate.runtimeSha === observedRuntimeSha ? candidate : plan;
}

export async function verifyManagementPreparationSource({git,plan}) {
  need(isManagementPreparationPlan(plan),'plan');
  await verifyJapanDriveCompletePricingProjection({git,plan:reviewedServingPlan()});
  return {runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,runtimeDiffSha256:plan.runtimeDiffSha256};
}

export async function verifyManagementPreparationCheckout(runtimeRoot,plan) {
  const git = async args => (await execute('/usr/bin/git',['--no-optional-locks',...args],
    {cwd:runtimeRoot,encoding:'utf8',maxBuffer:32*1024**2})).stdout;
  need((await git(['rev-parse','HEAD'])).trim() === plan.runtimeSha
    && (await git(['rev-parse','HEAD^{tree}'])).trim() === plan.runtimeTree,'checkout');
  await git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  return verifyManagementPreparationSource({git,plan});
}

export async function checkoutManagementPreparation({git,runnerTemp,plan,servingPlan}) {
  const preparationPlan = managementPreparationPlan(plan,servingPlan);
  if (preparationPlan === plan) return null;
  // The normal reviewed serving checkout already fetched this exact revision.
  await verifyManagementPreparationSource({git,plan:preparationPlan});
  const directory = path.join(runnerTemp,plan.market + '-runtime-' + preparationPlan.runtimeSha);
  need(await fs.lstat(directory).then(() => false,error => { if (error.code === 'ENOENT') return true; throw error; }),
    'checkout_exists');
  await git(['worktree','add','--quiet','--detach',directory,preparationPlan.runtimeSha]);
  return {directory,plan:preparationPlan};
}

/** Keep old accepted/rollback references valid. A new producer reference is
 * valid only under the exact reviewed serving successor that can read it. */
export function chinaPreparationReferenceCompatible(reference,plan) {
  if (!isManagementPreparationPlan(plan)) return reference?.pricingRuntimeSha === plan?.runtimeSha;
  return reference?.runtimeSha === plan.runtimeSha
    && [plan.preparationBinding.historicalRuntimeSha,plan.runtimeSha].includes(reference.pricingRuntimeSha);
}

export function chinaPreparationTransitionPassed(previous,candidate,plan) {
  return candidate?.runtimeSha === previous?.runtimeSha && candidate?.imageId === previous?.imageId
    && candidate?.pricingRuntimeSha === plan?.runtimeSha && candidate?.generationId !== previous?.generationId
    && chinaPreparationReferenceCompatible(previous,plan)
    && (!isManagementPreparationPlan(plan) || candidate.runtimeSha === plan.runtimeSha);
}

export function chinaAcceptedPreparationReference(reference,historicalPlan) {
  return reference?.pricingRuntimeSha === historicalPlan?.runtimeSha
    || ready() && reference?.runtimeSha === JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha
      && reference.pricingRuntimeSha === JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha;
}
