import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {loadBundle,auditBundle} from './audit-evidence.mjs';
const [aggregateRoot,expectationPath,outputPath]=process.argv.slice(2);
assert(process.argv.length===5,'Use: node test-audit-evidence.mjs HISTORICAL94_EXTRACT EXPECTATION_JSON NEW_OUTPUT_JSON');
const b=await loadBundle(aggregateRoot);
const e=JSON.parse(await fs.readFile(expectationPath));
assert.equal(auditBundle(b,e).passed,true);
const changes=[
 ['cycle incomplete',x=>x.cycle.completed=false],
 ['publication false',x=>x.cycle.published=false],
 ['wrong status',x=>x.cycle.status='already_accepted'],
 ['wrong runtime',x=>x.cycle.runtimeSha='0'.repeat(40)],
 ['changed generation',x=>x.cycle.acceptedGenerationId='gen_china_1_1'],
 ['changed manifest',x=>x.cycle.generationManifestSha256='0'.repeat(64)],
 ['changed source date',x=>x.cycle.sourceObservedAt='2026-12-02T00:00:00.000Z'],
 ['changed cursor',x=>x.cycle.sourceCursor++],
 ['source requests',x=>x.cycle.sourceRequests=1],
 ['encyclopedia writes',x=>x.cycle.encyclopediaWrites=1],
 ['pending lease release',x=>x.cycle.leaseReleasePending=true],
 ['lease held',x=>x.cycle.leaseReleased=false],
 ['retention not preserved',x=>x.cycle.retentionPreserved=false],
 ['host cleanup pending',x=>x.cycle.hostCleanupPending=true],
 ['image cleanup pending',x=>x.cycle.appImageCleanupPending=true],
 ['error carried',x=>x.cycle.errorCode='china_test_failed'],
 ['image not roundtripped',x=>x.image.archiveRoundTripVerified=false],
 ['private build data',x=>x.image.privateDataIncluded=true],
 ['wrong reviewed source',x=>x.image.selectionSocialPreviewReviewedSource.files--],
 ['wrong pricing proof',x=>x.image.servingCompatibility.pricingToServingDiffSha256='0'.repeat(64)],
 ['storage receipt mismatch',x=>x.storage.imageReceiptSha256='0'.repeat(64)],
 ['image archive mismatch',x=>x.storage.archiveSha256='0'.repeat(64)],
 ['incorrect fixture total',x=>x.image.selectionSocialPreviewFixtures.reports.chassisReliability.caseCount--],
 ['mini title changed',x=>x.mini.checks.cases[0].title='OTHER'],
 ['mini wrong nonce',x=>x.mini.nonce='0'.repeat(32)],
 ['mini substitution',x=>x.mini.checks.responseSubstitution=true],
 ['nbox nonce mismatch',x=>x.nbox.nonceSha256='0'.repeat(64)],
 ['nbox oracle mismatch',x=>x.nbox.oracleSha256='0'.repeat(64)],
 ['nbox wrong release',x=>x.nbox.checks.health[1].releaseSha='0'.repeat(40)],
 ['nbox partial',x=>x.nbox.checks.directory[0].complete=false],
 ['nbox stale',x=>x.nbox.checks.directory[0].stale=true],
 ['nbox warm difference',x=>x.nbox.checks.directory[1].codesSha256='0'.repeat(64)],
 ['fit GS6 absent',x=>x.fit.checks.directory[0].requiredCodePresent=false],
 ['fit extra request',x=>x.fit.publicRequests=5],
 ['fit mutation',x=>x.fit.productionMutations=1],
 ['fit source-date renewal',x=>x.fit.checks.directory[1].observedAt='2026-12-02T15:36:37.500Z'],
 ['timing veto restored',x=>x.cycle.serverTiming.speedGateRequired=true],
 ['photo foreign nonce',x=>x.photo.nonce='0'.repeat(32)],
 ['protected retained image deleted',x=>{x.cycle.appImageCleanup.runtimeSha=e.plan.retainedRuntime;x.cycle.appImageCleanup.imageId=e.retainedImage;}],
 ['cross-market writes',x=>x.cycle.otherMarketWrites=1],
 ['unexpected image cleanup',x=>x.cycle.appImageCleanup.completed=false]
];
const results=[];
for(const [name,mutate]of changes){const x=structuredClone(b);x.raw.image=b.raw.image;mutate(x);let failed=false;try{auditBundle(x,e);}catch{failed=true;}assert(failed,name);results.push({name,rejected:true});}
const r={kind:'recovered-release-auditor-negative-probes-v1',historicalPositive:'actual release94 reports under exact release94 plan; does not represent release96',positivePassed:true,negativeCases:results.length,negativeCasesRejected:results.length,passed:true,results};
await fs.writeFile(outputPath,JSON.stringify(r,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({positive:true,negativeCases:r.negativeCases,rejected:r.negativeCasesRejected,passed:true}));

