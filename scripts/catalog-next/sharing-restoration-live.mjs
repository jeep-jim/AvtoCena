import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {runJapanMiniRelatedCountLive} from './japan-mini-related-count-live.mjs';
import {beginSharingRestorationLiveDiagnostics, checkedSharingRestorationLiveDiagnostic,
  SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND} from './sharing-restoration-live-adapter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ADAPTER = new URL('./sharing-restoration-live-adapter.mjs', import.meta.url).href;
const hash = value => createHash('sha256').update(value).digest('hex');

export async function runSharingRestorationLive(options) {
  const diagnostics = beginSharingRestorationLiveDiagnostics(options.playwrightModule);
  let report, observation;
  try {
    // The original observer owns every request, wait, predicate, report byte
    // and failure. The adapter only observes existing Playwright calls.
    report = await runJapanMiniRelatedCountLive({...options, playwrightModule: ADAPTER});
  } finally {
    observation = diagnostics.snapshot(); diagnostics.close();
  }
  if (report.passed !== true) {
    try {
      const stat = await fs.lstat(options.outputFile);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > 64 * 1024) return report;
      const raw = await fs.readFile(options.outputFile), last = observation.viewports.at(-1);
      const sidecar = {version: 1, kind: SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND,
        runtimeSha: report.release, nonceSha256: hash(report.nonce), oracleSha256: report.oracleSha256,
        generationManifestSha256: report.generationManifestSha256, mainReportSha256: hash(raw), mainReportBytes: raw.length,
        mainReportCheckedAt: report.checkedAt, startedAt: observation.startedAt, finishedAt: new Date().toISOString(),
        failure: {stage: report.error?.stage, phase: last?.phase || observation.phase,
          phaseCompleted: last?.phaseCompleted ?? observation.phaseCompleted,
          viewportWidth: last?.width ?? null, timeout: report.error?.timeout === true}, viewports: observation.viewports};
      const safe = checkedSharingRestorationLiveDiagnostic(sidecar, {release: options.releaseSha,
        nonceSha256: hash(options.nonce), oracleSha256: report.oracleSha256,
        generationManifestSha256: report.generationManifestSha256, mainReportSha256: hash(raw), mainReportBytes: raw.length,
        startedAt: Date.parse(observation.startedAt), finishedAt: Date.now()});
      const output = options.diagnosticOutputFile || options.outputFile + '.diagnostic.json';
      if (!path.isAbsolute(output)) return report;
      await fs.writeFile(output, JSON.stringify(safe), {flag: 'wx', mode: 0o600});
    } catch { /* A missing diagnostic can never replace the original outcome. */ }
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw Error('arguments');
    const report = await runSharingRestorationLive({oraclePath: process.env.ORACLE_PATH,
      releaseSha: process.env.EXPECTED_RELEASE_SHA, nonce: process.env.VERIFICATION_NONCE,
      outputFile: path.resolve(process.env.OUTPUT || path.join(ROOT, 'catalog-next-japan-browser-report.json')),
      diagnosticOutputFile: process.env.SHARING_RESTORATION_LIVE_DIAGNOSTIC_OUTPUT,
      playwrightModule: process.env.PLAYWRIGHT_MODULE, chromeBin: process.env.CHROME_BIN,
      codeScope: process.env.CATALOG_CODE_SCOPE || 'catalog-japan-stability-v1'});
    console.log('JAPAN_BROWSER ' + JSON.stringify(report));
    if (!report.passed) process.exitCode = 1;
  } catch { console.error('japan_mini_live_report_failed'); process.exitCode = 1; }
}
