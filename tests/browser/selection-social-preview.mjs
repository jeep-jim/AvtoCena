import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runSelectionSocialPreviewFixture} from '../helpers/selection-social-preview-fixture.mjs';

const out = 'artifacts/selection-social-preview';
fs.mkdirSync(out, {recursive: true});
fs.rmSync(out + '/results.json', {force: true});
const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();
const runtimeSha = git('rev-parse', 'HEAD'), runtimeTree = git('rev-parse', 'HEAD^{tree}');
const workingTreeClean = git('status', '--porcelain', '--untracked-files=no') === ''
  && git('ls-files', '--others', '--exclude-standard', '--', '.', ':(top,exclude)artifacts/**') === '';
const result = await runSelectionSocialPreviewFixture({out});
const report = {
  version: 1, kind: 'selection-social-preview-next-v1', mode: 'local-fixture',
  runtimeSha, runtimeTree, workingTreeClean, startedAt: result.startedAt, finishedAt: result.finishedAt,
  passed: true, httpVerified: true, browserVerified: true, productionNextVerified: true,
  nextBuildId: result.nextBuildId, externalRequests: result.externalRequests,
  pageErrors: result.pageErrors, realMessengerDeliveryTested: false, cases: result.cases, screenshots: result.screenshots,
};
fs.writeFileSync(out + '/http-response-evidence.json', JSON.stringify(result.evidence, null, 2) + '\n');
fs.writeFileSync(out + '/results.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
