import {JAPAN_NATIONAL_RUNTIME as reviewedCatalogRuntime, JAPAN_NATIONAL_REVIEWED_FILES as reviewedCatalogFiles} from './catalog-budget-recovery-binding.mjs';
import {JAPAN_NATIONAL_RUNTIME as acceptedCatalogRuntime, JAPAN_NATIONAL_REVIEWED_FILES as acceptedCatalogFiles} from './catalog-budget-recovery-accepted-binding.mjs';
import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import {isJapanNationalProfile,JAPAN_NATIONAL_PROJECTED_PRICING_PATHS,verifyJapanNationalPricingProjection} from './japan-national-code-scope.mjs';
import {JAPAN_SUCCESSOR_CODE_SCOPE as MARKET_NAMES_SCOPE} from './market-names-code-scope.mjs';
import {JAPAN_SUCCESSOR_CODE_SCOPE as ENCYCLOPEDIA_DOMAIN_CODE_SCOPE} from './encyclopedia-domain-code-scope.mjs';
import {isCatalogIdentityProfile,CATALOG_IDENTITY_PROJECTED_PRICING_PATHS,verifyCatalogIdentityPricingProjection} from './catalog-identity-code-scope.mjs';
import {isCatalogBrandModelProfile} from './catalog-brand-model-code-scope.mjs';
import {readCatalogBrandModelFixtures} from './catalog-brand-model-code-browser.mjs';
import {isCatalogRecoveryProfile} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile} from './europe-model-search-speed-code-scope.mjs';
import {isEuropeModelSearchProfile} from './europe-model-search-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile} from './japan-drive-page-fill-europe-code-scope.mjs';
import {readJapanDrivePageFillEuropeFixtures} from './japan-drive-page-fill-europe-code-browser.mjs';
import {EUROPE_LOCAL_CODE_SCOPE, isEuropeLocalProfile, verifyEuropeLocalReviewedSource} from './europe-code-family.mjs';
import {readEuropeLocalFixtures} from './europe-local-code-browser.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, georgiaLocalProtectedExceptions, isGeorgiaLocalProfile, verifyGeorgiaLocalReviewedSource, verifyGeorgiaLocalPricingProjection} from './georgia-local-code-scope.mjs';
import {readGeorgiaLocalFixtures} from './georgia-local-code-browser.mjs';
import {GREEN_LOCAL_CODE_SCOPE, GREEN_LOCAL_PROTECTED_EXCEPTIONS, isGreenLocalProfile, verifyGreenLocalReviewedSource, verifyGreenLocalPricingProjection} from './green-local-code-scope.mjs';
import {readGreenLocalFixtures} from './green-local-code-browser.mjs';
import {KOREA_LOCAL_CODE_SCOPE, isKoreaLocalProfile, verifyKoreaLocalReviewedSource} from './korea-local-code-scope.mjs';
import {readKoreaLocalFixtures} from './korea-local-code-browser.mjs';
import {UAE_LOCAL_CODE_SCOPE, isUaeLocalProfile, verifyUaeLocalReviewedSource} from './uae-local-code-scope.mjs';
import {readUaeLocalFixtures} from './uae-local-code-browser.mjs';
import {readSelectionSocialPreviewFixtures} from './selection-social-preview-browser.mjs';
import {isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile, verifySelectionSocialPreviewFamilyReviewedSource as verifySelectionSocialPreviewReviewedSource} from './selection-usability-code-scope.mjs';
import {readJapanMiniRelatedCountFixtures} from './japan-mini-related-count-browser.mjs';
import {isJapanMiniRelatedCountProfile, verifyJapanMiniRelatedCountReviewedSource} from './japan-mini-related-count-code-scope.mjs';
import {readSelectionCitySharingFixtures} from './selection-city-sharing-browser.mjs';
import {isSelectionCitySharingProfile, verifySelectionCitySharingReviewedSource} from './selection-city-sharing-code-scope.mjs';
import {isJapanSanctionsUiProfile, verifyJapanSanctionsUiReviewedSource} from './japan-sanctions-ui-code-scope.mjs';
import {isStrictNumericCountUiProfile, verifyStrictNumericCountUiReviewedSource} from './strict-numeric-count-ui-code-scope.mjs';
import {isNumericCountUiProfile, verifyNumericCountUiReviewedSource} from './numeric-count-ui-code-scope.mjs';
import {isPrivacyUiProfile, PRIVACY_UI_PROTECTED_EXCEPTIONS, verifyPrivacyUiReviewedSource} from './privacy-ui-code-scope.mjs';
import {isJapanUiPhotoProfile, verifyJapanUiPhotoReviewedSource} from './japan-ui-photo-code-scope.mjs';
import {isCookieNoticeProfile, verifyCookieNoticeReviewedSource} from './cookie-notice-code-scope.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {constants, createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import http from 'node:http';
import {verifyServingCompatibility} from './serving-compatibility.mjs';
import {CRM_CHINA_CODE_SCOPE, CRM_CHINA_PROTECTED_EXCEPTIONS, isExactCrmChinaScope} from './crm-china-code-scope.mjs';
import {CRM_JAPAN_PHOTO_CODE_SCOPE, isExactCrmJapanPhotoScope} from './crm-japan-photo-code-scope.mjs';
import {JAPAN_PAGINATION_CODE_SCOPE, isExactJapanPaginationScope} from './japan-pagination-code-scope.mjs';
import {JAPAN_STABILITY_CODE_SCOPE, isExactJapanStabilityScope, japanObservedTimingRequired,
  japanCountAcceptance} from './japan-stability-code-scope.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const need = (condition, code) => assert(condition, 'china_image_' + code);
const hash = raw => createHash('sha256').update(raw).digest('hex');
const sha40 = value => /^[a-f0-9]{40}$/.test(value ?? '');
const sha64 = value => /^[a-f0-9]{64}$/.test(value ?? '');
const imageId = value => /^sha256:[a-f0-9]{64}$/.test(value ?? '');
const systemPath = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const protectedPaths = ['packages/engine', 'apps/web/lib/encyclopedia', 'apps/web/app/(crm)',
  'apps/web/components/site', 'data', 'apps/web/lib/business-settings.ts'];

export function requiresCollectionLinkReview(plan) {
  const files=plan?.runtimeSha===reviewedCatalogRuntime?reviewedCatalogFiles
    :plan?.runtimeSha===acceptedCatalogRuntime?acceptedCatalogFiles:[];
  return files.some(row => row.path === 'apps/web/components/site/CollectionControls.tsx');
}

export function japanNationalProtectedPathExceptions(plan, {lifecycleReview = false, reviewedPanel = []} = {}) {
  const reviewedSourceEvidence = lifecycleReview
    ? japanLifecycleFor(plan.runtimeSha).JAPAN_NATIONAL_REVIEWED_FILES
      .filter(row => row.path.startsWith('apps/web/lib/encyclopedia/')).map(row => row.path)
    : [];
  return [...JAPAN_NATIONAL_PROJECTED_PRICING_PATHS, ...reviewedSourceEvidence, ...reviewedPanel];
}

// No inherited storage credentials, Docker context, proxy/build arguments or
// user-selected daemon are passed to a child. Build output contains public
// committed sources only; all other commands return bounded stdout separately
// from stderr so a Docker warning cannot alter the inspected JSON.
export async function executeImageCommand(command, args, {
  cwd, env = {PATH: systemPath}, log = false, maximum = 8 * 1024 ** 2,
  timeoutMs = 120000,
} = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {cwd, env, stdio: ['ignore', 'pipe', 'pipe']});
    const stdout = [];
    let bytes = 0, failed = false, killTimer;
    const stop = () => {
      failed = true;
      child.kill('SIGTERM');
      killTimer ??= setTimeout(() => child.kill('SIGKILL'), 5000);
      killTimer.unref();
    };
    const timer = setTimeout(stop, timeoutMs);
    for (const [stream, isStdout] of [[child.stdout, true], [child.stderr, false]]) {
      stream.on('data', raw => {
        if (log) (isStdout ? process.stdout : process.stderr).write(raw);
        else {
          bytes += raw.length;
          if (bytes > maximum) stop();
          else if (isStdout) stdout.push(raw);
        }
      });
    }
    child.once('error', () => {
      clearTimeout(timer); clearTimeout(killTimer);
      reject(Error('china_image_command_start'));
    });
    child.once('close', code => {
      clearTimeout(timer); clearTimeout(killTimer);
      if (code === 0 && !failed) resolve(Buffer.concat(stdout));
      else reject(Error('china_image_command_failed'));
    });
  });
}

function json(raw, code) {
  try { return JSON.parse(String(raw)); }
  catch { throw Error('china_image_' + code); }
}

export async function verifyChinaImageRuntime({runtimeRoot, plan, execute = executeImageCommand}) {
  need(plan?.version === 1 && plan.market === 'china' && sha40(plan.runtimeSha) && sha40(plan.runtimeTree)
    && sha40(plan.retainedRuntime) && sha64(plan.runtimeDiffSha256), 'runtime_plan');
  need(Array.isArray(plan.runtimeFiles) && plan.runtimeFiles.length > 0
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && plan.runtimeFiles.every(name => typeof name === 'string' && name.length > 0
      && !name.startsWith('/') && !name.split('/').some(part => ['.', '..', ''].includes(part))
      && !/[\x00-\x1f\x7f\\]/.test(name)), 'runtime_file_list');
  const crm = plan.codeScope === CRM_CHINA_CODE_SCOPE || plan.codeScope === CRM_JAPAN_PHOTO_CODE_SCOPE;
  need(!crm || isExactCrmChinaScope(plan) || isExactCrmJapanPhotoScope(plan), 'crm_scope');
  need(plan.codeScope !== JAPAN_PAGINATION_CODE_SCOPE || isExactJapanPaginationScope(plan), 'pagination_scope');
  need(plan.codeScope !== JAPAN_STABILITY_CODE_SCOPE || isExactJapanStabilityScope(plan), 'stability_scope');
  need(plan.acceptancePolicy === undefined || isGeorgiaLocalProfile(plan) || isGreenLocalProfile(plan) || isKoreaLocalProfile(plan) || isUaeLocalProfile(plan) || isEuropeLocalProfile(plan) || (plan.codeScope === JAPAN_STABILITY_CODE_SCOPE
    && japanObservedTimingRequired(plan)), 'acceptance_policy');
  need(plan.countAcceptance === undefined || japanCountAcceptance(plan) === plan.countAcceptance, 'count_acceptance');
  const sourceRoot = await fs.realpath(runtimeRoot);
  const git = args => execute('/usr/bin/git', ['--no-optional-locks', ...args],
    {cwd: sourceRoot, maximum: 32 * 1024 ** 2});
  need(String(await git(['rev-parse', '--show-toplevel'])).trim() === sourceRoot, 'runtime_root');
  need(String(await git(['rev-parse', 'HEAD'])).trim() === plan.runtimeSha, 'runtime_commit');
  need(String(await git(['rev-parse', 'HEAD^{tree}'])).trim() === plan.runtimeTree, 'runtime_tree');
  await git(['diff', '--quiet', '--no-ext-diff', 'HEAD', '--']);
  await git(['merge-base', '--is-ancestor', plan.retainedRuntime, plan.runtimeSha]);
  const changed = String(await git(['diff', '--name-only', '-z', '--no-renames',
    plan.retainedRuntime, plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(JSON.stringify(changed) === JSON.stringify([...plan.runtimeFiles].sort()), 'runtime_scope');
  const difference = await git(['diff', '--binary', '--full-index', '--no-ext-diff', '--no-renames',
    plan.retainedRuntime, plan.runtimeSha]);
  need(hash(difference) === plan.runtimeDiffSha256, 'runtime_diff');
  need(plan.codeScope !== KOREA_LOCAL_CODE_SCOPE || isKoreaLocalProfile(plan), 'korea_scope');
  const koreaLocalReviewedSource = isKoreaLocalProfile(plan) ? await verifyKoreaLocalReviewedSource({git,plan}) : null;
  need(plan.codeScope !== UAE_LOCAL_CODE_SCOPE || isUaeLocalProfile(plan), 'uae_scope');
  need(plan.codeScope !== EUROPE_LOCAL_CODE_SCOPE || isEuropeLocalProfile(plan), 'europe_scope');
  const uaeLocalReviewedSource = isUaeLocalProfile(plan) ? await verifyUaeLocalReviewedSource({git,plan}) : null;
  const europeLocalReviewedSource = isEuropeLocalProfile(plan) ? await verifyEuropeLocalReviewedSource({git,plan}) : null;
  need(plan.codeScope !== GEORGIA_LOCAL_CODE_SCOPE || isGeorgiaLocalProfile(plan), 'georgia_scope');
  const georgiaLocalReviewedSource = isGeorgiaLocalProfile(plan) ? await verifyGeorgiaLocalReviewedSource({git,plan}) : null;
  need(plan.codeScope !== GREEN_LOCAL_CODE_SCOPE || isGreenLocalProfile(plan), 'green_scope');
  const greenLocalReviewedSource = isGreenLocalProfile(plan) ? await verifyGreenLocalReviewedSource({git,plan}) : null;
  const privacy = isPrivacyUiProfile(plan);
  const privacyUiReviewedSource = privacy ? await verifyPrivacyUiReviewedSource({git, plan}) : null;
  const uiPhoto = isJapanUiPhotoProfile(plan);
  const japanUiPhotoReviewedSource = uiPhoto ? await verifyJapanUiPhotoReviewedSource({git, plan}) : null;
  const cookie = isCookieNoticeProfile(plan);
  const cookieNoticeReviewedSource = cookie ? await verifyCookieNoticeReviewedSource({git, plan}) : null;
  const numericUi = isNumericCountUiProfile(plan);
  const numericCountUiReviewedSource = numericUi ? await verifyNumericCountUiReviewedSource({git, plan}) : null;
  const strictNumericUi = isStrictNumericCountUiProfile(plan);
  const strictNumericCountUiReviewedSource = strictNumericUi ? await verifyStrictNumericCountUiReviewedSource({git, plan}) : null;
  const sanctionsUi = isJapanSanctionsUiProfile(plan);
  const japanSanctionsUiReviewedSource = sanctionsUi ? await verifyJapanSanctionsUiReviewedSource({git, plan}) : null;
  const selectionSocialPreview = isSelectionSocialPreviewProfile(plan);
  const selectionSocialPreviewReviewedSource = selectionSocialPreview ? await verifySelectionSocialPreviewReviewedSource({git, plan}) : null;
  const japanMiniRelatedCount = isJapanMiniRelatedCountProfile(plan);
  const japanMiniRelatedCountReviewedSource = japanMiniRelatedCount ? await verifyJapanMiniRelatedCountReviewedSource({git, plan}) : null;
  const selectionCitySharing = isSelectionCitySharingProfile(plan);
  const selectionCitySharingReviewedSource = selectionCitySharing ? await verifySelectionCitySharingReviewedSource({git, plan}) : null;
  // Historical exceptions retain their exact contract. The new owner-requested
  // removal checks every before/after blob before admitting explicit exceptions.
  if (georgiaLocalReviewedSource) await verifyGeorgiaLocalPricingProjection({git,plan});
  if (greenLocalReviewedSource) await verifyGreenLocalPricingProjection({git,plan});
  const lifecycleReview = europeLocalReviewedSource && japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan);
  const successorReview = europeLocalReviewedSource && successorNational.isJapanNationalProfile(plan);
  const nationalReview = europeLocalReviewedSource && (isJapanNationalProfile(plan) || successorReview || lifecycleReview);
  if(lifecycleReview) await japanLifecycleFor(plan?.runtimeSha).verifyJapanNationalPricingProjection({git,plan});
  else if(successorReview) await successorNational.verifyJapanNationalPricingProjection({git,plan});
  else if(nationalReview) await verifyJapanNationalPricingProjection({git,plan});
  const chassisReview = europeLocalReviewedSource && isCatalogIdentityProfile(plan);
  if(chassisReview) await verifyCatalogIdentityPricingProjection({git,plan});
  // This exact release changes only the workflow label and the Green URL.
  // Check the whole file against its direct parent before allowing this one path.
  const reviewedPanel = [];
  if (lifecycleReview && requiresCollectionLinkReview(plan)) {
    const file = 'apps/web/components/site/CollectionControls.tsx';
    const before = await git(['show', plan.retainedRuntime + ':' + file]);
    const after = await git(['show', plan.runtimeSha + ':' + file]);
    const expected = String(before).replace("m.id==='china'?'Запуски и обновление в GitHub':'Открыть ручной запуск в GitHub'", "m.id==='japan'?'Запуски обновления кеша карточек в GitHub':'Запуски и обновление в GitHub'")
      .replace('catalog-refresh-green.yml','catalog-next-green-cycle.yml');
    need(Buffer.from(expected).equals(after) && !before.equals(after), 'collection_link_projection');
    reviewedPanel.push(file);
  }
  const exceptions = nationalReview ? japanNationalProtectedPathExceptions(plan,{lifecycleReview,reviewedPanel}) : chassisReview ? CATALOG_IDENTITY_PROJECTED_PRICING_PATHS
    : georgiaLocalReviewedSource ? georgiaLocalProtectedExceptions(plan)
    : greenLocalReviewedSource ? GREEN_LOCAL_PROTECTED_EXCEPTIONS
    : privacy ? PRIVACY_UI_PROTECTED_EXCEPTIONS : crm ? CRM_CHINA_PROTECTED_EXCEPTIONS : [];
  // Keep the one reviewed protected encyclopedia file visible in this
  // successor's signed image receipt. Historical profiles retain their exact
  // receipt shape.
  const receiptExceptions = nationalReview
    ? [ENCYCLOPEDIA_DOMAIN_CODE_SCOPE,MARKET_NAMES_SCOPE].includes(plan.codeScope) ? exceptions
      : [...JAPAN_NATIONAL_PROJECTED_PRICING_PATHS,...reviewedPanel]
    : exceptions;
  await git(['diff', '--quiet', '--no-ext-diff', plan.retainedRuntime, plan.runtimeSha, '--', ...protectedPaths,
    ...exceptions.map(name => ':(exclude,literal)' + name)]);
  return {runtimeSha: plan.runtimeSha, runtimeTree: plan.runtimeTree,
    retainedRuntime: plan.retainedRuntime, runtimeDiffSha256: plan.runtimeDiffSha256,
    runtimeFiles: changed, protectedPathsUnchanged: true,
    ...(plan.acceptancePolicy === undefined ? {} : {acceptancePolicy: plan.acceptancePolicy}),
    ...(plan.countAcceptance === undefined ? {} : {countAcceptance: plan.countAcceptance}),
    ...(koreaLocalReviewedSource ? {koreaLocalReviewedSource} : {}),
    ...(uaeLocalReviewedSource ? {uaeLocalReviewedSource} : {}),
    ...(europeLocalReviewedSource ? {europeLocalReviewedSource} : {}),
    ...(georgiaLocalReviewedSource ? {georgiaLocalReviewedSource} : {}),
    ...(greenLocalReviewedSource ? {greenLocalReviewedSource} : {}),
    ...(uiPhoto ? {japanUiPhotoReviewedSource} : {}),
    ...(cookie ? {cookieNoticeReviewedSource} : {}),
    ...(numericUi ? {numericCountUiReviewedSource} : {}),
    ...(strictNumericUi ? {strictNumericCountUiReviewedSource} : {}),
    ...(sanctionsUi ? {japanSanctionsUiReviewedSource} : {}),
    ...(selectionCitySharing ? {selectionCitySharingReviewedSource} : {}),
    ...(japanMiniRelatedCount ? {japanMiniRelatedCountReviewedSource} : {}),
    ...(selectionSocialPreview ? {selectionSocialPreviewReviewedSource} : {}),
    ...(nationalReview ? {protectedPathExceptions: [...receiptExceptions]}
      : chassisReview ? {protectedPathExceptions: [...CATALOG_IDENTITY_PROJECTED_PRICING_PATHS]}
      : georgiaLocalReviewedSource ? {protectedPathExceptions: [...georgiaLocalProtectedExceptions(plan)]}
      : greenLocalReviewedSource ? {protectedPathExceptions: [...GREEN_LOCAL_PROTECTED_EXCEPTIONS]}
      : privacy ? {protectedPathExceptions: [...PRIVACY_UI_PROTECTED_EXCEPTIONS], privacyUiReviewedSource}
      : crm ? {protectedPathExceptions: [...CRM_CHINA_PROTECTED_EXCEPTIONS]} : {})};
}

export function verifyChinaImageBuilder(info) {
  need(info?.ServerVersion === '29.1.3' && info.Driver === 'overlayfs'
    && Array.isArray(info.DriverStatus) && info.DriverStatus.some(row =>
      Array.isArray(row) && row[0] === 'driver-type' && row[1] === 'io.containerd.snapshotter.v1'), 'builder_store');
  return {version: info.ServerVersion, driver: info.Driver, driverType: 'io.containerd.snapshotter.v1'};
}

export function verifyChinaImageInspection(inspection, runtimeSha) {
  need(imageId(inspection?.Id) && inspection.Descriptor?.digest === inspection.Id
    && inspection.Os === 'linux' && inspection.Architecture === 'amd64'
    && Number.isSafeInteger(inspection.Size) && inspection.Size > 0, 'image_identity');
  const config = inspection.Config;
  need(config && config.Labels?.['org.opencontainers.image.revision'] === runtimeSha
    && config.Labels?.['org.opencontainers.image.source'] === 'https://github.com/jeep-jim/AvtoCena'
    && config.Labels?.['avtocena.application'] === 'web', 'image_config');
  need(Array.isArray(inspection.RootFS?.Layers) && inspection.RootFS.Layers.length > 0
    && inspection.RootFS.Layers.every(imageId), 'image_layers');
  // Historical receipts used this misleading name for Docker 29.1.3's packed
  // content size. Preserve that identity check for original receipt recovery;
  // capacity must use the explicit manifest snapshot measurement below.
  return {imageId: inspection.Id, imageUnpackedBytes: inspection.Size,
    configSha256: hash(JSON.stringify(config)), rootFsSha256: hash(JSON.stringify(inspection.RootFS)),
    platform: 'linux/amd64'};
}

/** Docker 29.1.3 exposes manifest usage through the Engine API, but its CLI
 * cannot request it. This GET uses only the caller's isolated Unix socket. */
export async function readChinaImageStorageInspection({dockerHost, imageId: identifier}) {
  need(typeof dockerHost === 'string' && dockerHost.startsWith('unix:///') && imageId(identifier), 'storage_request');
  const socketPath = dockerHost.slice('unix://'.length);
  need(socketPath === path.resolve(socketPath) && await fs.realpath(socketPath) === socketPath
    && (await fs.lstat(socketPath)).isSocket(), 'builder_socket');
  return new Promise((resolve, reject) => {
    const request = http.request({socketPath, method: 'GET',
      path: '/v1.52/images/' + encodeURIComponent(identifier) + '/json?manifests=true',
      headers: {Accept: 'application/json', Connection: 'close'}, signal: AbortSignal.timeout(15000)}, response => {
      if (response.statusCode !== 200) { response.resume(); reject(Error('china_image_storage_status')); return; }
      const parts = []; let size = 0;
      response.on('data', part => {
        size += part.length;
        if (size > 512 * 1024) { request.destroy(); reject(Error('china_image_storage_size')); }
        else parts.push(part);
      });
      response.on('error', () => reject(Error('china_image_storage_transport')));
      response.on('end', () => {
        try { resolve(json(Buffer.concat(parts), 'storage_json')); }
        catch (error) { reject(error); }
      });
    });
    request.on('error', () => reject(Error('china_image_storage_transport')));
    request.end();
  });
}

export function verifyChinaImageStorageInspection(inspection, runtimeSha) {
  const identity = verifyChinaImageInspection(inspection, runtimeSha);
  need(Array.isArray(inspection.Manifests) && inspection.Manifests.length === 1, 'storage_manifests');
  const manifest = inspection.Manifests[0], unpacked = manifest?.ImageData?.Size?.Unpacked;
  need(manifest?.Kind === 'image' && manifest.Available === true && imageId(manifest.ID)
    && manifest.Descriptor?.digest === manifest.ID
    && manifest.ImageData?.Platform?.os === 'linux' && manifest.ImageData.Platform.architecture === 'amd64'
    && Number.isSafeInteger(unpacked) && unpacked > 0
    && Number.isSafeInteger(manifest.Size?.Content) && manifest.Size.Content > 0
    && Number.isSafeInteger(manifest.Size?.Total) && manifest.Size.Total === manifest.Size.Content + unpacked
    && inspection.Size >= manifest.Size.Content
    && Number.isSafeInteger(inspection.Size + unpacked), 'storage_usage');
  return {imageId: identity.imageId, configSha256: identity.configSha256, rootFsSha256: identity.rootFsSha256,
    platform: identity.platform, manifestId: manifest.ID,
    // In this pinned Engine version top-level Size counts packed descriptors,
    // including any index metadata outside the single image manifest.
    contentBytes: inspection.Size, unpackedBytes: unpacked, totalBytes: inspection.Size + unpacked};
}

const storageProofKeys = ['version', 'kind', 'imageId', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'platform',
  'archiveBytes', 'archiveSha256', 'imageReceiptSha256', 'configSha256', 'rootFsSha256', 'manifestId',
  'contentBytes', 'unpackedBytes', 'totalBytes', 'builder'].sort();

export function verifyChinaImageStorageProof(proof, {imageReceipt, imageReceiptSha256}) {
  need(proof && JSON.stringify(Object.keys(proof).sort()) === JSON.stringify(storageProofKeys)
    && proof.version === 1 && proof.kind === 'china-image-storage-v1', 'storage_proof');
  need(sha64(imageReceiptSha256) && proof.imageReceiptSha256 === imageReceiptSha256
    && imageId(proof.imageId) && imageId(proof.manifestId)
    && ['runtimeSha', 'runtimeTree'].every(key => sha40(proof[key]))
    && ['runtimeDiffSha256', 'archiveSha256', 'configSha256', 'rootFsSha256'].every(key => sha64(proof[key]))
    && ['imageId', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'configSha256', 'rootFsSha256', 'platform']
      .every(key => proof[key] === imageReceipt[key])
    && proof.platform === 'linux/amd64' && proof.archiveBytes === imageReceipt.bytes
    && proof.archiveSha256 === imageReceipt.sha256, 'storage_binding');
  const builder = proof.builder;
  need(builder && Object.keys(builder).sort().join(',') === 'driver,driverType,version'
    && builder.version === '29.1.3' && builder.driver === 'overlayfs' && builder.driverType === 'io.containerd.snapshotter.v1'
    && ['version', 'driver', 'driverType'].every(key => builder[key] === imageReceipt.builder?.[key]), 'storage_builder');
  need(['archiveBytes', 'contentBytes', 'unpackedBytes', 'totalBytes']
      .every(key => Number.isSafeInteger(proof[key]) && proof[key] > 0)
    && proof.contentBytes <= proof.archiveBytes
    && proof.totalBytes === proof.contentBytes + proof.unpackedBytes, 'storage_bytes');
  return proof;
}

export function createChinaImageStorageProof({inspection, verifiedImageIdentity, imageReceipt, imageReceiptSha256}) {
  const identity = verifiedImageIdentity;
  need(identity && imageReceipt
    && Object.keys(identity).sort().join(',') === 'configSha256,imageId,imageUnpackedBytes,platform,rootFsSha256'
    && ['imageId', 'configSha256', 'rootFsSha256', 'platform'].every(key => identity[key] === imageReceipt[key])
    && Number.isSafeInteger(identity.imageUnpackedBytes) && identity.imageUnpackedBytes > 0,
  'storage_cli_identity');
  const receiptContentBytes = Object.hasOwn(imageReceipt, 'imageContentBytes')
    ? imageReceipt.imageContentBytes : imageReceipt.imageUnpackedBytes;
  need(identity.imageUnpackedBytes === receiptContentBytes, 'storage_cli_identity');
  const usage = verifyChinaImageStorageInspection(inspection, imageReceipt.runtimeSha);
  need(['imageId', 'rootFsSha256', 'platform'].every(key => usage[key] === identity[key])
    && usage.contentBytes === identity.imageUnpackedBytes, 'storage_identity');
  // CLI and Engine API Config serialization can differ for the same immutable
  // image. Keep the receipt's exact fresh CLI identity proof, and bind the API
  // usage independently to that image's descriptor, platform and RootFS.
  const proof = {version: 1, kind: 'china-image-storage-v1', ...usage,
    configSha256: identity.configSha256, rootFsSha256: identity.rootFsSha256,
    runtimeSha: imageReceipt.runtimeSha, runtimeTree: imageReceipt.runtimeTree,
    runtimeDiffSha256: imageReceipt.runtimeDiffSha256, archiveBytes: imageReceipt.bytes,
    archiveSha256: imageReceipt.sha256, imageReceiptSha256, builder: {...imageReceipt.builder}};
  return verifyChinaImageStorageProof(proof, {imageReceipt, imageReceiptSha256});
}

async function fileSeal(filename) {
  const before = await fs.lstat(filename);
  need(before.isFile() && before.nlink === 1 && !before.isSymbolicLink(), 'regular_file');
  const digest = createHash('sha256');
  for await (const raw of createReadStream(filename, {flags: constants.O_RDONLY | constants.O_NOFOLLOW})) digest.update(raw);
  const after = await fs.lstat(filename);
  need(after.isFile() && before.size === after.size && before.ino === after.ino
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, 'file_changed');
  return {bytes: after.size, sha256: digest.digest('hex')};
}

async function assertNoPrivateBuildInput(context) {
  for (const prefix of ['', 'apps/web/', 'apps/bot/']) {
    for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
      try { await fs.lstat(path.join(context, prefix + name)); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      throw Error('china_image_private_input');
    }
  }
  try { await fs.lstat(path.join(context, 'data/knowledge/encyclopedia/calculation-v1.json')); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  throw Error('china_image_private_input');
}

export async function buildChinaReleaseImage({runtimeRoot, plan, pricingPlan, runnerTemp, dockerHost,
  execute = executeImageCommand, readStorageInspection = readChinaImageStorageInspection, onProgress = () => {}}) {
  const temporary = await fs.realpath(runnerTemp);
  need(path.isAbsolute(temporary) && temporary !== path.parse(temporary).root, 'runner_temp');
  need(typeof dockerHost === 'string' && dockerHost.startsWith('unix:///'), 'builder_socket');
  const socketPath = dockerHost.slice('unix://'.length);
  need(socketPath.startsWith(temporary + path.sep) && socketPath === path.resolve(socketPath)
    && await fs.realpath(socketPath) === socketPath && (await fs.lstat(socketPath)).isSocket(), 'builder_socket');
  const proof = await verifyChinaImageRuntime({runtimeRoot, plan, execute});
  const servingCompatibility = await verifyServingCompatibility({runtimeRoot, servingPlan: plan, pricingPlan});
  // Source verification runs before browser fixtures in CI. Generated evidence
  // is mandatory at build admission and remains bound to the final receipt.
  const selectionSocialPreview = isSelectionSocialPreviewProfile(plan);
  const selectionSocialPreviewFixtures = selectionSocialPreview
    ? await readSelectionSocialPreviewFixtures({runtimeRoot, plan}) : null;
  const japanMiniRelatedCount = isJapanMiniRelatedCountProfile(plan);
  const japanMiniRelatedCountFixtures = japanMiniRelatedCount
    ? await readJapanMiniRelatedCountFixtures({runtimeRoot, plan}) : null;
  const selectionCitySharing = isSelectionCitySharingProfile(plan);
  const selectionCitySharingFixtures = selectionCitySharing
    ? await readSelectionCitySharingFixtures({runtimeRoot, plan}) : null;
  const koreaLocalFixtures = isKoreaLocalProfile(plan) ? await readKoreaLocalFixtures({runtimeRoot,plan}) : null;
  const uaeLocalFixtures = isUaeLocalProfile(plan) ? await readUaeLocalFixtures({runtimeRoot,plan}) : null;
  const encyclopediaDomain = [ENCYCLOPEDIA_DOMAIN_CODE_SCOPE,MARKET_NAMES_SCOPE].includes(plan.codeScope);
  const europeLocalFixtures = isEuropeLocalProfile(plan) ? await readEuropeLocalFixtures({runtimeRoot,plan}) : null;
  const catalogBrandModelFixtures = isCatalogBrandModelProfile(plan) ? await readCatalogBrandModelFixtures({runtimeRoot,plan}) : null;
  const japanDrivePageFillEuropeFixtures = (!encyclopediaDomain&&(isCatalogBrandModelProfile(plan)||isJapanDrivePageFillEuropeProfile(plan)||isEuropeModelSearchProfile(plan)||isCatalogRecoveryProfile(plan)||isEuropeModelSearchSpeedProfile(plan))) ? await readJapanDrivePageFillEuropeFixtures({runtimeRoot,plan}) : null;
  const georgiaLocalFixtures = isGeorgiaLocalProfile(plan) ? await readGeorgiaLocalFixtures({runtimeRoot,plan}) : null;
  const greenLocalFixtures = isGreenLocalProfile(plan) ? await readGreenLocalFixtures({runtimeRoot,plan}) : null;
  const verifyFixtureEvidenceUnchanged = async () => {
    if (catalogBrandModelFixtures) need(JSON.stringify(await readCatalogBrandModelFixtures({runtimeRoot,plan})) === JSON.stringify(catalogBrandModelFixtures), 'catalog_brand_model_fixture_changed');
    if (georgiaLocalFixtures) need(JSON.stringify(await readGeorgiaLocalFixtures({runtimeRoot,plan})) === JSON.stringify(georgiaLocalFixtures), 'georgia_fixture_changed');
    if (greenLocalFixtures) need(JSON.stringify(await readGreenLocalFixtures({runtimeRoot,plan})) === JSON.stringify(greenLocalFixtures), 'green_fixture_changed');
    if (uaeLocalFixtures) need(JSON.stringify(await readUaeLocalFixtures({runtimeRoot,plan})) === JSON.stringify(uaeLocalFixtures), 'uae_fixture_changed');
    if (japanDrivePageFillEuropeFixtures) need(JSON.stringify(await readJapanDrivePageFillEuropeFixtures({runtimeRoot,plan})) === JSON.stringify(japanDrivePageFillEuropeFixtures), 'japan_page_fill_europe_fixture_changed');
    if (europeLocalFixtures) need(JSON.stringify(await readEuropeLocalFixtures({runtimeRoot,plan})) === JSON.stringify(europeLocalFixtures), 'europe_fixture_changed');
    if (koreaLocalFixtures) need(JSON.stringify(await readKoreaLocalFixtures({runtimeRoot,plan})) === JSON.stringify(koreaLocalFixtures), 'korea_fixture_changed');
    if (selectionSocialPreview) need(JSON.stringify(await readSelectionSocialPreviewFixtures({runtimeRoot, plan}))
      === JSON.stringify(selectionSocialPreviewFixtures), 'selection_social_preview_fixture_changed');
    if (japanMiniRelatedCount) need(JSON.stringify(await readJapanMiniRelatedCountFixtures({runtimeRoot, plan}))
      === JSON.stringify(japanMiniRelatedCountFixtures), 'japan_mini_related_count_fixture_changed');
    if (selectionCitySharing) need(JSON.stringify(await readSelectionCitySharingFixtures({runtimeRoot, plan}))
      === JSON.stringify(selectionCitySharingFixtures), 'selection_fixture_changed');
  };
  const directory = path.join(temporary, 'china-release-build');
  await fs.mkdir(directory, {mode: 0o700}); // A previous completed or incomplete build is never overwritten.
  const context = path.join(directory, 'context');
  const dockerConfig = path.join(directory, 'docker-config');
  const archive = path.join(directory, 'source.tar');
  const image = path.join(directory, 'image.tar');
  const env = {PATH: systemPath, DOCKER_CONFIG: dockerConfig, DOCKER_HOST: dockerHost, DOCKER_BUILDKIT: '1'};
  const docker = (args, options = {}) => execute('/usr/bin/docker', ['--host=' + dockerHost, ...args], {...options, env});
  try {
    for (const folder of [context, dockerConfig]) await fs.mkdir(folder, {mode: 0o700});
    await verifyFixtureEvidenceUnchanged();
    const builder = verifyChinaImageBuilder(json(await docker(['info', '--format', '{{json .}}']), 'builder_json'));
    onProgress({phase: 'china_image_source', runtimeSha: proof.runtimeSha});
    await execute('/usr/bin/git', ['-C', runtimeRoot, 'archive', '--format=tar', '--output=' + archive, plan.runtimeSha]);
    await execute('/usr/bin/tar', ['--extract', '--file', archive, '--directory', context, '--no-same-owner']);
    await assertNoPrivateBuildInput(context);
    await verifyChinaImageRuntime({runtimeRoot, plan, execute});
    await verifyServingCompatibility({runtimeRoot, servingPlan: plan, pricingPlan});
    const sourceArchive = await fileSeal(archive);
    const tag = 'avtocena-china-runtime:' + plan.runtimeSha + '-' + randomBytes(6).toString('hex');
    onProgress({phase: 'china_image_build', runtimeSha: proof.runtimeSha});
    await verifyFixtureEvidenceUnchanged();
    await docker(['build', '--pull', '--platform=linux/amd64', '--provenance=false', '--sbom=false',
      '--label', 'org.opencontainers.image.revision=' + plan.runtimeSha,
      '--label', 'org.opencontainers.image.source=https://github.com/jeep-jim/AvtoCena',
      '--label', 'avtocena.application=web', '--tag', tag, context], {log: true, timeoutMs: 3600000});
    const inspect = async reference => json(await docker(['image', 'inspect', '--format', '{{json .}}', reference]), 'inspect_json');
    const inspected = verifyChinaImageInspection(await inspect(tag), plan.runtimeSha);
    await verifyChinaImageRuntime({runtimeRoot, plan, execute});
    onProgress({phase: 'china_image_archive_roundtrip', imageId: inspected.imageId});
    // Keep the saved OCI descriptor intact: selecting a platform during export
    // can rewrite an index. The build itself is exclusively linux/amd64.
    await docker(['image', 'save', '--output', image, tag], {timeoutMs: 900000});
    need(JSON.stringify(verifyChinaImageInspection(await inspect(tag), plan.runtimeSha)) === JSON.stringify(inspected), 'export_changed');
    const archiveSeal = await fileSeal(image);
    need(archiveSeal.bytes > 0, 'empty_archive');
    // Only this fresh image in the explicitly isolated daemon is removed. No
    // force, prune, container run, host contact or application activation.
    await docker(['image', 'rm', inspected.imageId]);
    await docker(['image', 'load', '--input', image], {timeoutMs: 900000});
    const restored = verifyChinaImageInspection(await inspect(inspected.imageId), plan.runtimeSha);
    need(JSON.stringify(restored) === JSON.stringify(inspected), 'archive_roundtrip');
    need(JSON.stringify(await fileSeal(image)) === JSON.stringify(archiveSeal), 'archive_changed');
    await verifyChinaImageRuntime({runtimeRoot, plan, execute});
    const storageInspection = await readStorageInspection({dockerHost, imageId: inspected.imageId});
    const storage = verifyChinaImageStorageInspection(storageInspection, plan.runtimeSha);
    await verifyFixtureEvidenceUnchanged();
    const receipt = {version: 1, kind: 'china-runtime-image-v1', market: 'china',
      ...(plan.codeScope === undefined ? {} : {codeScope: plan.codeScope}),
      ...proof, ...inspected, ...archiveSeal, builder, sourceArchive, servingCompatibility,
      ...(koreaLocalFixtures ? {koreaLocalFixtures} : {}),
      ...(uaeLocalFixtures ? {uaeLocalFixtures} : {}),
      ...(europeLocalFixtures ? {europeLocalFixtures} : {}),
      ...(catalogBrandModelFixtures ? {catalogBrandModelFixtures} : {}),
      ...(japanDrivePageFillEuropeFixtures ? {japanDrivePageFillEuropeFixtures} : {}),
      ...(georgiaLocalFixtures ? {georgiaLocalFixtures} : {}),
      ...(greenLocalFixtures ? {greenLocalFixtures} : {}),
      ...(selectionCitySharing ? {selectionCitySharingFixtures} : {}),
      ...(japanMiniRelatedCount ? {japanMiniRelatedCountFixtures} : {}),
      ...(selectionSocialPreview ? {selectionSocialPreviewFixtures} : {}),
      imageContentBytes: storage.contentBytes, imageUnpackedBytes: storage.unpackedBytes,
      pricingRuntimeSha: pricingPlan.runtimeSha, pricingRuntimeTree: pricingPlan.runtimeTree,
      archiveRoundTripVerified: true, activationAuthorized: false,
      hostContacted: false, privateDataIncluded: false};
    await fs.chmod(image, 0o400);
    const receiptRaw = JSON.stringify(receipt, null, 2) + '\n';
    const storageProof = createChinaImageStorageProof({inspection: storageInspection, verifiedImageIdentity: restored,
      imageReceipt: receipt, imageReceiptSha256: hash(receiptRaw)});
    await fs.writeFile(path.join(directory, 'image-receipt.json'), receiptRaw, {mode: 0o400, flag: 'wx'});
    await fs.writeFile(path.join(directory, 'image-storage-proof.json'), JSON.stringify(storageProof, null, 2) + '\n',
      {mode: 0o400, flag: 'wx'});
    onProgress({phase: 'china_image_ready', runtimeSha: receipt.runtimeSha, imageId: receipt.imageId,
      bytes: receipt.bytes, sha256: receipt.sha256, contentBytes: storage.contentBytes,
      unpackedBytes: storage.unpackedBytes, hostContacted: false});
    return receipt;
  } finally {
    // These paths were created by this invocation under its private output.
    // Preserve only the image/receipt; never clear any daemon or other stage.
    for (const filename of [context, archive, dockerConfig]) await fs.rm(filename, {recursive: true, force: true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3, 'arguments');
    const plan = JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next/china-serving-plan.json'), 'utf8'));
    const pricingPlan = JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next/china-plan.json'), 'utf8'));
    await buildChinaReleaseImage({runtimeRoot: path.resolve(process.argv[2]), plan, pricingPlan,
      runnerTemp: process.env.RUNNER_TEMP, dockerHost: process.env.CHINA_BUILD_DOCKER_HOST,
      onProgress: value => console.log(JSON.stringify(value))});
  } catch (error) {
    console.error(/^china_image_[a-z_]+$/.test(error?.message ?? '') ? error.message : 'china_image_build_failed');
    process.exitCode = 1;
  }
}
