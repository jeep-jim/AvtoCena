import {projectJapanLifecycleDailyRelease,projectJapanLifecycleWorkflow} from './japan-lifecycle-release-projection.mjs';
import assert from 'node:assert/strict';

// Exact C6 additive private-candidate gate, reversed before every historical
// installer projection. No historical digest or admission predicate changes.
export const JAPAN_CANDIDATE_DAILY_RETAINED_SHA256 = "dd16582c19ee95fc25771f1b91dbd35356a3a6162b2017eb60097cea0d4a56be";
const changes = Object.freeze([
  {
    "before": "",
    "after": "import {JAPAN_CANDIDATE_WARMUP_POLICY, runJapanCandidateWarmup, checkedJapanCandidateWarmupProof,\n  japanCandidateWarmupProofSha256} from './japan-candidate-warmup.mjs';\nimport {checkedJapanCandidateFailure,japanCandidateFailureFromObservation} from './japan-candidate-diagnostics.mjs';\n"
  },
  {
    "before": "        session = await use.openSession({root, directory, privateKey});\n",
    "after": "        session = await use.openSession({root, directory, privateKey, ...(successor ? {captureSshPeer:true} : {})});\n"
  },
  {
    "before": "",
    "after": "        ...(successor ? {japanCandidateWarmupPolicy:JAPAN_CANDIDATE_WARMUP_POLICY} : {}),\n"
  },
  {
    "before": "      await guard(); session ??= await use.openSession({root, directory, privateKey});\n",
    "after": "      await guard(); session ??= await use.openSession({root, directory, privateKey, ...(successor ? {captureSshPeer:true} : {})});\n"
  },
  {
    "before": "",
    "after": "      let japanCandidateWarmup;\n      if (successor) {\n        await guard(); await progress('release_japan_candidate_warmup');\n        try {\n          japanCandidateWarmup = await runJapanCandidateWarmup({session,plan,assertAuthority:guard,onProgress});\n        } catch (error) {\n          try {\n            const failure = error.japanCandidateFailure ? checkedJapanCandidateFailure(error.japanCandidateFailure,plan)\n              : japanCandidateFailureFromObservation(session.japanCandidateObservation,plan,error);\n            await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup-failure.json'),\n              JSON.stringify(failure,null,2)+'\\n',{flag:'wx',mode:0o600,signal:AbortSignal.timeout(1000)});\n          } catch { /* Optional diagnostic never replaces the original gate failure. */ }\n          throw error;\n        }\n        await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup.json'),\n          JSON.stringify(japanCandidateWarmup,null,2)+'\\n',{flag:'wx',mode:0o600});\n      }\n"
  },
  {
    "before": "          const switched = await session.call('switch');\n",
    "after": "          const warmSwitch = successor ? {japanCandidateWarmupSha256:\n            japanCandidateWarmupProofSha256(checkedJapanCandidateWarmupProof(japanCandidateWarmup,plan))} : undefined;\n          let switched;\n          try { switched = await session.call('switch',warmSwitch); }\n          catch (error) {\n            if (successor) try {\n              const failure = error.japanCandidateFailure ? checkedJapanCandidateFailure(error.japanCandidateFailure,plan)\n                : japanCandidateFailureFromObservation(session.japanCandidateObservation,plan,error);\n              await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup-failure.json'),\n                JSON.stringify(failure,null,2)+'\\n',{flag:'wx',mode:0o600,signal:AbortSignal.timeout(1000)});\n            } catch { /* Optional diagnostic never changes switch/rollback authority. */ }\n            throw error;\n          }\n"
  }
].map(Object.freeze));
export function projectJapanCandidateDailyRelease(value) {
  let source = projectJapanLifecycleDailyRelease(value);
  if (!source.includes("from './japan-candidate-warmup.mjs'")) return source;
  for (const {before,after} of changes) {
    assert.equal(source.split(after).length,2,'Japan candidate installer delta must match its exact reviewed bytes');
    source = source.replace(after,()=>before);
  }
  return source;
}

export const JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256 = "265aca7382265f8ca7a775b06bd323444a7f814ded90ce59f9be1247e172c673";
export function projectJapanCandidateWorkflow(source) {
  source=projectJapanLifecycleWorkflow(source);
  const after = "            catalog-next-japan-candidate-warmup.json\n            catalog-next-japan-candidate-warmup-failure.json\n";
  assert.equal(source.split(after).length,2,'Japan candidate artifact delta must match its exact reviewed bytes');
  return source.replace(after,'');
}
