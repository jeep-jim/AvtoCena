import {acceptsInvoiceWebReader,aleadoReaders} from './catalog-search-readers.mjs';
import * as acceptedRecovery from './catalog-budget-recovery-accepted-scope.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as namesDomain from './market-names-code-scope.mjs';
import * as encyclopediaDomain from './encyclopedia-domain-code-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import * as lifecycleNational from './japan-lifecycle-scope.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {JAPAN_DRIVE_COMPLETE_MODE,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,
  JAPAN_DRIVE_COMPLETE_CODE_PATHS,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_COMPLETE_PRICING_DIFF,JAPAN_DRIVE_COMPLETE_PRICING_FILES,
  isJapanDriveCompleteProfile,japanDriveCompleteReleaseBindingReady,
  verifyJapanDriveCompletePricingProjection} from './japan-drive-complete-code-scope.mjs';

import * as initialNational from './japan-national-initial-scope.mjs';
import * as currentNational from './japan-national-code-scope.mjs';
import {CATALOG_IDENTITY_MODE,CATALOG_IDENTITY_EXACT_SOURCE_PROOF,
  CATALOG_IDENTITY_CODE_PATHS,CATALOG_IDENTITY_RETAINED_SERVING_PLAN,
  CATALOG_IDENTITY_PRICING_DIFF,CATALOG_IDENTITY_PRICING_FILES,
  isCatalogIdentityProfile,catalogIdentityReleaseBindingReady,
  verifyCatalogIdentityPricingProjection} from './catalog-identity-code-scope.mjs';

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
// A producer must match an independently reviewed serving image. Retaining the
// preceding worker is essential during the interval between controller and app
// publication: the old app must neither revert to legacy pricing nor use a
// not-yet-installed successor.
const knowledge = {
  ready:() => JAPAN_DRIVE_COMPLETE_MODE === 'knowledge-only' && japanDriveCompleteReleaseBindingReady(),
  matches:isJapanDriveCompleteProfile,proof:JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,
  files:JAPAN_DRIVE_COMPLETE_CODE_PATHS,retained:JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
  pricingDiff:JAPAN_DRIVE_COMPLETE_PRICING_DIFF,pricingFiles:JAPAN_DRIVE_COMPLETE_PRICING_FILES,
  verify:verifyJapanDriveCompletePricingProjection,
};
const identity = {
  ready:() => knowledge.ready() && CATALOG_IDENTITY_MODE === 'chassis-and-japan-drive' && catalogIdentityReleaseBindingReady()
    && CATALOG_IDENTITY_EXACT_SOURCE_PROOF.retainedRuntime === knowledge.proof.runtimeSha
    && knowledge.matches(CATALOG_IDENTITY_RETAINED_SERVING_PLAN),
  matches:isCatalogIdentityProfile,proof:CATALOG_IDENTITY_EXACT_SOURCE_PROOF,
  files:CATALOG_IDENTITY_CODE_PATHS,retained:CATALOG_IDENTITY_RETAINED_SERVING_PLAN,
  pricingDiff:CATALOG_IDENTITY_PRICING_DIFF,pricingFiles:CATALOG_IDENTITY_PRICING_FILES,
  verify:verifyCatalogIdentityPricingProjection,
};
const nationalEntry = (source,parent) => ({
  ready:() => parent.ready() && source.JAPAN_NATIONAL_MODE === 'japan-national-drive' && source.japanNationalReleaseBindingReady()
    && source.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime === parent.proof.runtimeSha
    && parent.matches(source.JAPAN_NATIONAL_RETAINED_SERVING_PLAN),
  matches:source.isJapanNationalProfile,proof:source.JAPAN_NATIONAL_EXACT_SOURCE_PROOF,
  files:source.JAPAN_NATIONAL_CODE_PATHS,retained:source.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
  pricingDiff:source.JAPAN_NATIONAL_PRICING_DIFF,pricingFiles:source.JAPAN_NATIONAL_PRICING_FILES,
  verify:source.verifyJapanNationalPricingProjection,
});
const initial = nationalEntry(initialNational,identity);
const national = nationalEntry(currentNational,initial);
const successor = nationalEntry(successorNational,national);
const lifecycle = nationalEntry(lifecycleNational,successor);
const first = nationalEntry(firstResults,lifecycle);
const accepted = nationalEntry(acceptedRecovery,first);
const restored = nationalEntry(recoveryNational,accepted);
const names = nationalEntry(namesDomain,accepted);
const encyclopedia = nationalEntry(encyclopediaDomain,accepted);
const profile = sha => [names,encyclopedia,restored,accepted,first,lifecycle,successor,national,initial,identity,knowledge].find(entry => sha && entry.proof?.runtimeSha === sha && entry.ready());
const retainedProducer = entry => entry === names || entry === encyclopedia || entry === restored || entry === accepted || entry === first || entry === lifecycle || entry === successor || entry === national || entry === initial || entry === identity ? entry.retained : null;
export const isManagementPreparationRuntime = runtimeSha => Boolean(profile(runtimeSha));
const prior = plan => historical[plan?.market]?.some(([sha,tree]) => plan.runtimeSha === sha && plan.runtimeTree === tree);
const pins = ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'];
const reviewedRuntime = entry => ({
  ...Object.fromEntries(pins.map(key => [key,entry.proof[key]])),runtimeFiles:[...entry.files],
});
const reviewedServingPlan = entry => ({...entry.retained,...reviewedRuntime(entry),
  ...(entry===names?{codeScope:namesDomain.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:namesDomain.MARKET_NAMES_SERVING_PLAN.acceptancePolicy}:{}),
  ...(entry===encyclopedia?{codeScope:encyclopediaDomain.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:undefined}:{}),
  ...(entry===accepted?{codeScope:acceptedRecovery.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:acceptedRecovery.JAPAN_SUCCESSOR_TIMING_POLICY}:{}),
  ...(entry===restored?{codeScope:recoveryNational.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:recoveryNational.JAPAN_SUCCESSOR_TIMING_POLICY}:{}),
  ...(entry===first?{codeScope:firstResults.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:firstResults.JAPAN_SUCCESSOR_TIMING_POLICY}:{}),
  ...(entry===lifecycle?{codeScope:lifecycleNational.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:lifecycleNational.JAPAN_SUCCESSOR_TIMING_POLICY}:{}),
  ...(entry===successor?{codeScope:successorNational.JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:successorNational.JAPAN_SUCCESSOR_TIMING_POLICY}:{}),
  pricingToServingDiffSha256:entry.pricingDiff,pricingToServingFiles:[...entry.pricingFiles]});

/** The historical serving plan still describes the accepted generation. This
 * additional plan describes only a future producer, and never rewrites a saved
 * generation, source reference, image receipt or code-only release lineage. */
export function managementPreparationPlan(plan,servingPlan) {
  const entry = profile(servingPlan?.runtimeSha);
  if (!entry?.matches(servingPlan)) return plan;
  need(prior(plan) && scope(plan),'historical_plan');
  const {proof} = entry;
  return {...plan,...reviewedRuntime(entry),
    preparationBinding:{version:1,kind:'management-knowledge-preparation-v1',
      historicalRuntimeSha:plan.runtimeSha,historicalRuntimeTree:plan.runtimeTree,
      servingRuntimeSha:proof.runtimeSha,reviewedManifestSha256:proof.manifestSha256}};
}

export function isManagementPreparationPlan(plan) {
  const entry = profile(plan?.runtimeSha), binding = plan?.preparationBinding;
  return Boolean(entry) && historical[plan?.market] !== undefined && scope(plan)
    && pins.every(key => plan[key] === entry.proof[key])
    && same(plan.runtimeFiles,entry.files)
    && binding?.version === 1 && binding.kind === 'management-knowledge-preparation-v1'
    && same(Object.keys(binding).sort(),['historicalRuntimeSha','historicalRuntimeTree','kind','reviewedManifestSha256','servingRuntimeSha','version'])
    && prior({market:plan.market,runtimeSha:binding.historicalRuntimeSha,runtimeTree:binding.historicalRuntimeTree})
    && binding.servingRuntimeSha === entry.proof.runtimeSha && binding.reviewedManifestSha256 === entry.proof.manifestSha256;
}

/** A checked, actually running successor enables the producer. Merely checking
 * out a candidate or changing a controller plan does not enable new batches. */
export function selectManagementPreparationPlan(plan,servingPlan,observedRuntimeSha,verifiedServingRuntimeShas) {
  const candidate = managementPreparationPlan(plan,servingPlan);
  if (candidate === plan) return plan;
  if (candidate.runtimeSha === observedRuntimeSha) return candidate;
  const retained = retainedProducer(profile(candidate.runtimeSha));
  // A UAE cycle has already verified its serving chain. Its web-only
  // successors retain the same reviewed preparation checkout as the search sibling.
  const uaeWebReader = plan.market === 'uae' && verifiedServingRuntimeShas?.at(-1) === names.proof.runtimeSha
    && !verifiedServingRuntimeShas.includes(observedRuntimeSha)
    && acceptsInvoiceWebReader(verifiedServingRuntimeShas,observedRuntimeSha);
  if (candidate.runtimeSha===restored.proof.runtimeSha
      && (observedRuntimeSha===names.proof.runtimeSha||aleadoReaders.includes(observedRuntimeSha)||uaeWebReader)
      && names.ready() && retained?.runtimeSha===names.proof.retainedRuntime && ['korea','uae','europe'].includes(plan.market))
    return managementPreparationPlan(plan,retained);
  if (retained && observedRuntimeSha === retained.runtimeSha) return managementPreparationPlan(plan,retained);
  return plan;
}

export async function verifyManagementPreparationSource({git,plan}) {
  need(isManagementPreparationPlan(plan),'plan');
  const entry = profile(plan.runtimeSha);
  await entry.verify({git,plan:reviewedServingPlan(entry)});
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
  const plans = [preparationPlan];
  const retained = retainedProducer(profile(preparationPlan.runtimeSha));
  if (retained) plans.push(managementPreparationPlan(plan,retained));
  const directories = [];
  for (const candidate of plans) {
    await verifyManagementPreparationSource({git,plan:candidate});
    const directory = path.join(runnerTemp,plan.market + '-runtime-' + candidate.runtimeSha);
    need(await fs.lstat(directory).then(() => false,error => { if (error.code === 'ENOENT') return true; throw error; }),
      'checkout_exists');
    directories.push(directory);
  }
  for (const [index,candidate] of plans.entries())
    await git(['worktree','add','--quiet','--detach',directories[index],candidate.runtimeSha]);
  return {directory:directories[0],plan:preparationPlan,directories};
}

const acceptedProducer = (reference,historicalSha) => {
  const entry = profile(reference?.runtimeSha), parent = retainedProducer(entry);
  return Boolean(entry) && (reference.pricingRuntimeSha === historicalSha
    || reference.pricingRuntimeSha === entry.proof.runtimeSha
    || parent !== null && reference.pricingRuntimeSha === parent.runtimeSha
    // The first national image may still carry its accepted chassis-priced
    // generation at the time of the next code-only release.
    || entry === national && reference.pricingRuntimeSha === identity.proof.runtimeSha
    || entry === successor && [identity.proof.runtimeSha,initial.proof.runtimeSha].includes(reference.pricingRuntimeSha)
    || entry === restored && reference.pricingRuntimeSha === first.proof.runtimeSha
    || (entry === restored || entry === accepted || entry === names) && [identity.proof.runtimeSha,initial.proof.runtimeSha,national.proof.runtimeSha,successor.proof.runtimeSha,lifecycle.proof.runtimeSha].includes(reference.pricingRuntimeSha)
    || entry === first && [identity.proof.runtimeSha,initial.proof.runtimeSha,national.proof.runtimeSha,successor.proof.runtimeSha].includes(reference.pricingRuntimeSha)
    || entry === lifecycle && [identity.proof.runtimeSha,initial.proof.runtimeSha,national.proof.runtimeSha].includes(reference.pricingRuntimeSha));
};

/** A data-only update on the new image may inherit an unchanged historical
 * generation or its exact reviewed producer. It never changes images. */
export function chinaPreparationReferenceCompatible(reference,plan) {
  if (!isManagementPreparationPlan(plan)) return !plan?.preparationBinding && reference?.pricingRuntimeSha === plan?.runtimeSha;
  return reference?.runtimeSha === plan.runtimeSha && acceptedProducer(reference,plan.preparationBinding.historicalRuntimeSha);
}

export function chinaPreparationTransitionPassed(previous,candidate,plan) {
  return candidate?.runtimeSha === previous?.runtimeSha && candidate?.imageId === previous?.imageId
    && candidate?.pricingRuntimeSha === plan?.runtimeSha && candidate?.generationId !== previous?.generationId
    && chinaPreparationReferenceCompatible(previous,plan)
    && (!isManagementPreparationPlan(plan) || candidate.runtimeSha === plan.runtimeSha);
}

export function chinaAcceptedPreparationReference(reference,historicalPlan) {
  return reference?.pricingRuntimeSha === historicalPlan?.runtimeSha || acceptedProducer(reference,historicalPlan?.runtimeSha);
}
