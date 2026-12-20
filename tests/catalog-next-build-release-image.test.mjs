import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {buildChinaReleaseImage, executeImageCommand, verifyChinaImageBuilder,
  verifyChinaImageRuntime, verifyChinaImageInspection, createChinaImageStorageProof, verifyChinaImageStorageInspection,
  verifyChinaImageStorageProof, collectionControlsProjectionPassed} from '../scripts/catalog-next/build-release-image.mjs';

const hash = raw => createHash('sha256').update(raw).digest('hex');
const validBuilder = {ServerVersion: '29.1.3', Driver: 'overlayfs',
  DriverStatus: [['driver-type', 'io.containerd.snapshotter.v1']]};
const absent = filename => assert.rejects(fs.lstat(filename), {code: 'ENOENT'});

test('reviewed collection controls projection is exact and rejects unrelated successor edits', () => {
  const before = Buffer.from("const label=m.id==='china'?'Запуски и обновление в GitHub':'Открыть ручной запуск в GitHub';\n"
    + "const workflow='catalog-refresh-green.yml';\n");
  const after = Buffer.from("const label=m.id==='japan'?'Запуски обновления кеша карточек в GitHub':'Запуски и обновление в GitHub';\n"
    + "const workflow='catalog-next-green-cycle.yml';\n");
  assert.equal(collectionControlsProjectionPassed(before, after), true);
  assert.equal(collectionControlsProjectionPassed(before, before), false);
  assert.equal(collectionControlsProjectionPassed(before,
    Buffer.concat([after, Buffer.from('// unrelated edit\n')])), false);
  assert.equal(collectionControlsProjectionPassed(before,
    Buffer.from(String(after).replace('catalog-next-green-cycle.yml', 'other.yml'))), false);
});

// Isolate the pinned profile and already-validated fixture-reader boundary in
// a child process. Git/tar/files, build ordering and receipt generation remain
// real; the strict browser JSON/PNG admission has its own contract tests.
test('selection evidence phase boundaries keep source verification independent and build admission mandatory', async t => {
  if (!process.execArgv.includes('--experimental-test-module-mocks')) {
    const env = {...process.env};
    delete env.NODE_TEST_CONTEXT;
    const result = execFileSync(process.execPath, ['--experimental-test-module-mocks', '--test', '--test-reporter=tap',
      '--test-name-pattern=^selection evidence', fileURLToPath(import.meta.url)],
    {env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, maxBuffer: 2 * 1024 ** 2});
    for (const line of ['# tests 8', '# pass 8', '# fail 0', '# skipped 0'])
      assert(result.toString().split('\n').includes(line), 'all seven phase scenarios must execute: ' + line);
    return;
  }
  const scopeUrl = new URL('../scripts/catalog-next/selection-city-sharing-code-scope.mjs', import.meta.url);
  const originalScope = await import(scopeUrl.href);
  const selectedPlans = new WeakSet(), fixtureReads = [];
  t.mock.module(scopeUrl.href, {namedExports: {...originalScope,
    isSelectionCitySharingProfile: plan => selectedPlans.has(plan) || originalScope.isSelectionCitySharingProfile(plan),
    verifySelectionCitySharingReviewedSource: async options => selectedPlans.has(options.plan)
      ? {kind: 'synthetic-reviewed-source', runtimeSha: options.plan.runtimeSha}
      : originalScope.verifySelectionCitySharingReviewedSource(options),
  }});
  const fixtureFile = runtimeRoot => path.join(runtimeRoot, 'artifacts', 'validated-selection-fixtures.json');
  t.mock.module(new URL('../scripts/catalog-next/selection-city-sharing-browser.mjs', import.meta.url).href,
    {namedExports: {readSelectionCitySharingFixtures: async ({runtimeRoot, plan}) => {
      fixtureReads.push(runtimeRoot);
      const proof = JSON.parse(await fs.readFile(fixtureFile(runtimeRoot), 'utf8'));
      assert(proof.passed === true && proof.runtimeSha === plan.runtimeSha
        && proof.runtimeTree === plan.runtimeTree, 'synthetic_fixture_invalid');
      return proof;
    }}});
  const selectedBuilder = await import(new URL('../scripts/catalog-next/build-release-image.mjs?selection-phase-test', import.meta.url).href);
  const prepare = async subtest => {
    const f = await fixture(subtest);
    selectedPlans.add(f.options.plan);
    f.proof = {version: 1, kind: 'selection-city-sharing-fixture-proof-v1', passed: true,
      runtimeSha: f.options.plan.runtimeSha, runtimeTree: f.options.plan.runtimeTree,
      reports: {city: {sha256: hash('reviewed fixture bytes')}}};
    f.writeProof = async proof => {
      await fs.mkdir(path.dirname(fixtureFile(f.runtimeRoot)), {recursive: true});
      await fs.writeFile(fixtureFile(f.runtimeRoot), JSON.stringify(proof));
    };
    return f;
  };
  await t.test('selection evidence: source-only verification succeeds before any generated fixture exists', async subtest => {
    const f = await prepare(subtest), before = fixtureReads.length;
    const source = await selectedBuilder.verifyChinaImageRuntime(f.options);
    assert.equal(source.selectionCitySharingReviewedSource.runtimeSha, f.options.plan.runtimeSha);
    assert.equal(Object.hasOwn(source, 'selectionCitySharingFixtures'), false);
    assert.equal(fixtureReads.length, before);
    await absent(path.dirname(fixtureFile(f.runtimeRoot)));
  });
  await t.test('selection evidence: missing fixture refuses the build before any Docker command or build directory', async subtest => {
    const f = await prepare(subtest), docker = fakeDocker(f);
    await assert.rejects(selectedBuilder.buildChinaReleaseImage({...f.options,
      execute: docker.execute, readStorageInspection: docker.readStorageInspection}), {code: 'ENOENT'});
    assert.equal(docker.calls.length, 0);
    await absent(path.join(f.runnerTemp, 'china-release-build'));
  });
  await t.test('selection evidence: invalid fixture cannot fall back to source-only approval', async subtest => {
    const f = await prepare(subtest), docker = fakeDocker(f);
    await f.writeProof({...f.proof, passed: false});
    await assert.rejects(selectedBuilder.buildChinaReleaseImage({...f.options,
      execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /synthetic_fixture_invalid/);
    assert.equal(docker.calls.length, 0);
  });
  await t.test('selection evidence: fixture changed after admission is refused before the first Docker command', async subtest => {
    const f = await prepare(subtest), docker = fakeDocker(f);
    await f.writeProof(f.proof);
    const mkdir = fs.mkdir.bind(fs);
    subtest.mock.method(fs, 'mkdir', async (directory, options) => {
      const result = await mkdir(directory, options);
      if (directory === path.join(f.runnerTemp, 'china-release-build'))
        await f.writeProof({...f.proof, reports: {city: {sha256: hash('changed fixture bytes')}}});
      return result;
    });
    await assert.rejects(selectedBuilder.buildChinaReleaseImage({...f.options,
      execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_selection_fixture_changed/);
    assert.equal(docker.calls.length, 0);
    await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
  });
  await t.test('selection evidence: fixture changed during source preparation is refused before Docker build', async subtest => {
    const f = await prepare(subtest);
    await f.writeProof(f.proof);
    const docker = fakeDocker(f), execute = async (command, args, options) => {
      const result = await docker.execute(command, args, options);
      if (command === '/usr/bin/tar') await f.writeProof({...f.proof, reports: {city: {sha256: hash('changed before build')}}});
      return result;
    };
    await assert.rejects(selectedBuilder.buildChinaReleaseImage({...f.options, execute,
      readStorageInspection: docker.readStorageInspection}), /china_image_selection_fixture_changed/);
    assert.equal(docker.calls.some(args => args[0] === 'build'), false);
    await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
  });
  await t.test('selection evidence: fixture changed during image roundtrip cannot produce a receipt', async subtest => {
    const f = await prepare(subtest);
    await f.writeProof(f.proof);
    const docker = fakeDocker(f, {onLoad: () => f.writeProof({...f.proof,
      reports: {city: {sha256: hash('changed after build')}}})});
    await assert.rejects(selectedBuilder.buildChinaReleaseImage({...f.options,
      execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_selection_fixture_changed/);
    assert.equal(docker.calls.some(args => args[1] === 'load'), true);
    await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
  });
  await t.test('selection evidence: unchanged evidence is reread and included exactly in the sealed receipt', async subtest => {
    const f = await prepare(subtest), before = fixtureReads.length, docker = fakeDocker(f);
    await f.writeProof(f.proof);
    const receipt = await selectedBuilder.buildChinaReleaseImage({...f.options,
      execute: docker.execute, readStorageInspection: docker.readStorageInspection});
    assert.equal(fixtureReads.length - before, 4);
    assert.deepEqual(receipt.selectionCitySharingFixtures, f.proof);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json')))
      .selectionCitySharingFixtures, f.proof);
  });
});

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-image-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const runtimeRoot = path.join(directory, 'runtime');
  const runnerTemp = path.join(directory, 'runner');
  await fs.mkdir(runtimeRoot); await fs.mkdir(runnerTemp);
  const git = args => execFileSync('/usr/bin/git', args,
    {cwd: runtimeRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  const commit = () => {
    git(['add', '.']);
    git(['-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture',
      'commit', '--no-gpg-sign', '-m', 'fixture']);
  };
  git(['init', '--quiet']);
  await fs.writeFile(path.join(runtimeRoot, 'Dockerfile'), 'FROM scratch\nCMD ["/app"]\n');
  await fs.writeFile(path.join(runtimeRoot, 'public.mjs'), 'export const publicValue = 1;\n');
  commit();
  const retainedRuntime = git(['rev-parse', 'HEAD']).trim();
  await fs.writeFile(path.join(runtimeRoot, 'public.mjs'), 'export const publicValue = 2;\n');
  commit();
  const plan = () => {
    const runtimeSha = git(['rev-parse', 'HEAD']).trim(), runtimeTree = git(['rev-parse', 'HEAD^{tree}']).trim();
    return {version: 1, market: 'china', minimumYear: 2014, retainedRuntime, runtimeSha, runtimeTree,
      pricingRuntimeSha: runtimeSha, pricingRuntimeTree: runtimeTree, pricingToServingDiffSha256: hash(''), pricingToServingFiles: [],
      runtimeDiffSha256: hash(git(['diff', '--binary', '--full-index', '--no-ext-diff', '--no-renames', retainedRuntime, 'HEAD'])),
      runtimeFiles: git(['diff', '--name-only', '--no-renames', retainedRuntime, 'HEAD']).trim().split('\n')};
  };
  const socket = path.join(runnerTemp, 'daemon.sock');
  // This unit environment cannot bind sockets. Simulate only this inode's
  // socket type; realpath containment/symlink checks and all Git/tar/files are
  // real. No production bypass or actual Docker daemon is used by these tests.
  await fs.writeFile(socket, 'fake Docker socket');
  const realLstat = fs.lstat.bind(fs);
  t.mock.method(fs, 'lstat', async (filename, ...args) => {
    const metadata = await realLstat(filename, ...args);
    return String(filename) === socket ? {isSocket: () => true} : metadata;
  });
  return {directory, runtimeRoot, runnerTemp, git, commit, plan,
    options: {runtimeRoot, runnerTemp, plan: plan(), pricingPlan: plan(), dockerHost: 'unix://' + socket}};
}

function fakeDocker(f, {builder = validBuilder, onBuild, onLoad, changeRestoredId = false} = {}) {
  const calls = [];
  const inspection = {Id: 'sha256:' + 'a'.repeat(64), Descriptor: {digest: 'sha256:' + 'a'.repeat(64)},
    Os: 'linux', Architecture: 'amd64', Size: 8192,
    RootFS: {Type: 'layers', Layers: ['sha256:' + 'b'.repeat(64)]},
    Manifests: [{ID: 'sha256:' + 'd'.repeat(64), Descriptor: {digest: 'sha256:' + 'd'.repeat(64)},
      Kind: 'image', Available: true, Size: {Content: 8100, Total: 8100 + 1_171_000_000},
      ImageData: {Platform: {os: 'linux', architecture: 'amd64'}, Size: {Unpacked: 1_171_000_000}}}],
    Config: {WorkingDir: '/app', Entrypoint: ['existing-bootstrap'], Cmd: ['unchanged-command'],
      Labels: {'org.opencontainers.image.revision': f.options.plan.runtimeSha,
        'org.opencontainers.image.source': 'https://github.com/jeep-jim/AvtoCena', 'avtocena.application': 'web'}}};
  let image, removed = false, loaded = false;
  return {calls, inspection, readStorageInspection: async args => {
    assert.deepEqual(args, {dockerHost: f.options.dockerHost, imageId: inspection.Id});
    assert(loaded, 'snapshot usage is measured after the archive was loaded');
    return structuredClone(inspection);
  }, execute: async (command, originalArgs, options) => {
    if (command !== '/usr/bin/docker') return executeImageCommand(command, originalArgs, options);
    assert.equal(originalArgs[0], '--host=' + f.options.dockerHost);
    assert.deepEqual(Object.keys(options.env).sort(), ['DOCKER_BUILDKIT', 'DOCKER_CONFIG', 'DOCKER_HOST', 'PATH']);
    assert.equal(options.env.DOCKER_HOST, f.options.dockerHost);
    const args = originalArgs.slice(1); calls.push(args);
    if (args[0] === 'info') return Buffer.from(JSON.stringify(builder));
    if (args[0] === 'build') {
      const context = args.at(-1);
      assert.equal(await fs.readFile(path.join(context, 'public.mjs'), 'utf8'), 'export const publicValue = 2;\n');
      await absent(path.join(context, '.git'));
      await absent(path.join(context, '.env.local'));
      await absent(path.join(context, 'resources'));
      assert(args.includes('--platform=linux/amd64'));
      assert(args.includes('--provenance=false'));
      assert(args.includes('--sbom=false'));
      assert(!args.some(arg => /build-arg|secret|ssh|volume|mount|network=host/.test(arg)));
      await onBuild?.(context);
      return Buffer.alloc(0);
    }
    if (args[0] === 'image' && args[1] === 'inspect') {
      if (removed) assert(loaded, 'the image must really be loaded after removal before inspect succeeds');
      return Buffer.from(JSON.stringify(loaded && changeRestoredId
        ? {...inspection, Id: 'sha256:' + 'c'.repeat(64), Descriptor: {digest: 'sha256:' + 'c'.repeat(64)}} : inspection));
    }
    if (args[0] === 'image' && args[1] === 'save') {
      image = args[args.indexOf('--output') + 1];
      await fs.writeFile(image, Buffer.alloc(16384, 17), {flag: 'wx'});
      return Buffer.alloc(0);
    }
    if (args[0] === 'image' && args[1] === 'rm') {
      assert.deepEqual(args, ['image', 'rm', inspection.Id]);
      assert(image); removed = true;
      return Buffer.alloc(0);
    }
    if (args[0] === 'image' && args[1] === 'load') {
      assert(removed); assert.equal(args[args.indexOf('--input') + 1], image);
      loaded = true; await onLoad?.(image, inspection);
      return Buffer.alloc(0);
    }
    assert.fail('unexpected Docker operation: ' + args.join(' '));
  }};
}

test('exact committed source builds a sealed image receipt only after save/remove/load identity check', async t => {
  const f = await fixture(t);
  // Neither an untracked secret nor the calling process's environment is a build input.
  await fs.writeFile(path.join(f.runtimeRoot, '.env.local'), 'A_REAL_SECRET_MUST_NOT_BE_COPIED=fixture\n');
  const docker = fakeDocker(f), progress = [];
  const result = await buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection, onProgress: value => progress.push(value)});
  const output = path.join(f.runnerTemp, 'china-release-build');
  const image = await fs.readFile(path.join(output, 'image.tar'));
  assert.equal(result.sha256, hash(image)); assert.equal(result.bytes, image.length);
  assert.equal(result.runtimeSha, f.options.plan.runtimeSha); assert.equal(result.runtimeTree, f.options.plan.runtimeTree);
  assert.equal(result.runtimeDiffSha256, f.options.plan.runtimeDiffSha256);
  assert.equal(result.imageId, docker.inspection.Id); assert.equal(result.archiveRoundTripVerified, true);
  assert.equal(result.imageContentBytes, 8192);
  assert.equal(result.imageUnpackedBytes, 1_171_000_000);
  assert.equal(result.configSha256, hash(JSON.stringify(docker.inspection.Config)));
  assert.equal(result.pricingRuntimeSha, f.options.pricingPlan.runtimeSha);
  assert.equal(result.servingCompatibility.protectedPricingPathsUnchanged, true);
  assert.equal(result.hostContacted, false); assert.equal(result.activationAuthorized, false);
  assert.deepEqual(result.builder, {version: '29.1.3', driver: 'overlayfs', driverType: 'io.containerd.snapshotter.v1'});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(output, 'image-receipt.json'), 'utf8')), result);
  const receiptRaw = await fs.readFile(path.join(output, 'image-receipt.json'));
  const storageProof = JSON.parse(await fs.readFile(path.join(output, 'image-storage-proof.json')));
  assert.equal(storageProof.imageReceiptSha256, hash(receiptRaw));
  assert.equal(storageProof.contentBytes, 8192); assert.equal(storageProof.unpackedBytes, 1_171_000_000);
  assert.equal(storageProof.totalBytes, 1_171_008_192);
  assert.equal((await fs.stat(path.join(output, 'image.tar'))).mode & 0o777, 0o400);
  assert.deepEqual((await fs.readdir(output)).sort(), ['image-receipt.json', 'image-storage-proof.json', 'image.tar']);
  assert.equal(progress.at(-1).phase, 'china_image_ready');
  assert.equal(docker.calls.filter(args => args[1] === 'rm').length, 1);
  assert.equal(docker.calls.filter(args => args[1] === 'load').length, 1);
});

test('fresh CLI identity authenticates the receipt when the storage API serializes Config differently', async t => {
  const f = await fixture(t), docker = fakeDocker(f);
  // These synthetic values use the seven API Config keys observed on the
  // original image. A legacy CLI representation includes additional defaults.
  const apiConfig = {ExposedPorts: {'3000/tcp': {}}, Env: ['NODE_ENV=production'],
    Entrypoint: ['existing-bootstrap'], Cmd: ['unchanged-command'], WorkingDir: '/app',
    Labels: docker.inspection.Config.Labels, ArgsEscaped: true};
  docker.inspection.Config = {User: '', ...structuredClone(apiConfig), Volumes: null, OnBuild: null};
  const cliConfigSha256 = hash(JSON.stringify(docker.inspection.Config));
  assert.notEqual(cliConfigSha256, hash(JSON.stringify(apiConfig)));
  const receipt = await buildChinaReleaseImage({...f.options, execute: docker.execute,
    readStorageInspection: async args => {
      const inspection = await docker.readStorageInspection(args);
      inspection.Config = structuredClone(apiConfig);
      return inspection;
    }});
  const directory = path.join(f.runnerTemp, 'china-release-build');
  const receiptRaw = await fs.readFile(path.join(directory, 'image-receipt.json'));
  const proof = JSON.parse(await fs.readFile(path.join(directory, 'image-storage-proof.json')));
  assert.equal(receipt.configSha256, cliConfigSha256);
  assert.equal(proof.configSha256, cliConfigSha256);
  assert.equal(proof.imageReceiptSha256, hash(receiptRaw));
  assert.equal(proof.imageId, docker.inspection.Id);
  assert.equal(proof.rootFsSha256, hash(JSON.stringify(docker.inspection.RootFS)));
  assert.equal(proof.contentBytes, 8192); assert.equal(proof.unpackedBytes, 1_171_000_000);
  assert.equal(docker.calls.filter(args => args[1] === 'inspect').length, 3);
});

test('a wrong source commit, tree, diff or file scope cannot produce an image', async t => {
  const f = await fixture(t);
  for (const change of [{runtimeSha: '0'.repeat(40)}, {runtimeTree: '0'.repeat(40)},
    {runtimeDiffSha256: '0'.repeat(64)}, {runtimeFiles: ['unreviewed.mjs']},
    {runtimeFiles: ['../escape']}, {runtimeFiles: ['public.mjs', 'public.mjs']}]) {
    await assert.rejects(verifyChinaImageRuntime({runtimeRoot: f.runtimeRoot, plan: {...f.options.plan, ...change}}), /china_image_/);
  }
  await absent(path.join(f.runnerTemp, 'china-release-build'));
});

test('canonical image source verifies across short and full Git abbreviations without changing source', async t => {
  const f = await fixture(t);
  const source = f.git(['ls-files', '--stage']);
  f.git(['config', 'core.abbrev', '7']);
  const plan = f.plan();
  const abbreviated = hash(f.git(['diff', '--binary', '--no-ext-diff', '--no-renames',
    plan.retainedRuntime, plan.runtimeSha]));
  assert.notEqual(abbreviated, plan.runtimeDiffSha256);
  for (const abbreviation of ['40', '7']) {
    f.git(['config', 'core.abbrev', abbreviation]);
    assert.deepEqual(f.plan(), plan);
    const proof = await verifyChinaImageRuntime({runtimeRoot: f.runtimeRoot, plan});
    assert.equal(proof.runtimeDiffSha256, plan.runtimeDiffSha256);
    assert.deepEqual(proof.runtimeFiles, plan.runtimeFiles);
    await assert.rejects(verifyChinaImageRuntime({runtimeRoot: f.runtimeRoot,
      plan: {...plan, runtimeDiffSha256: abbreviated}}), /china_image_runtime_diff/);
    assert.equal(f.git(['ls-files', '--stage']), source);
    assert.equal(f.git(['status', '--porcelain']), '');
  }
});

test('changed image source bytes in the same files cannot reuse a reviewed canonical digest', async t => {
  const f = await fixture(t);
  f.git(['config', 'core.abbrev', '7']);
  const reviewed = f.plan();
  await fs.writeFile(path.join(f.runtimeRoot, 'public.mjs'), 'export const publicValue = 3;\n'); f.commit();
  f.git(['config', 'core.abbrev', '40']);
  const changed = f.plan();
  assert.deepEqual(changed.runtimeFiles, reviewed.runtimeFiles);
  assert.notEqual(changed.runtimeSha, reviewed.runtimeSha);
  assert.notEqual(changed.runtimeTree, reviewed.runtimeTree);
  assert.notEqual(changed.runtimeDiffSha256, reviewed.runtimeDiffSha256);
  await assert.rejects(verifyChinaImageRuntime({runtimeRoot: f.runtimeRoot,
    plan: {...changed, runtimeDiffSha256: reviewed.runtimeDiffSha256}}), /china_image_runtime_diff/);
});

test('a tracked local edit is refused before any Docker command', async t => {
  const f = await fixture(t), docker = fakeDocker(f);
  await fs.writeFile(path.join(f.runtimeRoot, 'public.mjs'), 'changed after review\n');
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_command_failed/);
  assert.equal(docker.calls.length, 0);
  await absent(path.join(f.runnerTemp, 'china-release-build'));
});

test('an exact diff still cannot contain formula, encyclopedia, admin or settings changes', async t => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.runtimeRoot, 'packages/engine'), {recursive: true});
  await fs.writeFile(path.join(f.runtimeRoot, 'packages/engine/formula.js'), 'changed formula\n');
  f.commit();
  await assert.rejects(verifyChinaImageRuntime({runtimeRoot: f.runtimeRoot, plan: f.plan()}), /china_image_command_failed/);
});

test('default, remote and symlinked Docker daemons are refused', async t => {
  const f = await fixture(t), docker = fakeDocker(f);
  const link = path.join(f.runnerTemp, 'alias.sock');
  await fs.symlink(f.options.dockerHost.slice('unix://'.length), link);
  for (const host of [undefined, 'tcp://localhost:2375', 'unix:///var/run/docker.sock', 'unix://' + link]) {
    await assert.rejects(buildChinaReleaseImage({...f.options, dockerHost: host, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_builder_socket/);
  }
  assert.equal(docker.calls.length, 0);
});

test('classic image store and an unpinned Docker version are refused', () => {
  for (const builder of [{...validBuilder, Driver: 'overlay2'}, {...validBuilder, ServerVersion: '28.5.2'},
    {...validBuilder, DriverStatus: []}]) assert.throws(() => verifyChinaImageBuilder(builder), /china_image_builder_store/);
});

test('storage proof uses explicit snapshot usage and authenticates the unchanged legacy receipt bytes', async t => {
  const f = await fixture(t), docker = fakeDocker(f), inspection = docker.inspection;
  const receipt = {...f.options.plan, imageId: inspection.Id, platform: 'linux/amd64', bytes: 16384,
    sha256: hash('archive'), configSha256: hash(JSON.stringify(inspection.Config)),
    rootFsSha256: hash(JSON.stringify(inspection.RootFS)), imageUnpackedBytes: inspection.Size,
    builder: {version: '29.1.3', driver: 'overlayfs', driverType: 'io.containerd.snapshotter.v1'}};
  const original = JSON.stringify(receipt, null, 2) + '\n', receiptHash = hash(original);
  const verifiedImageIdentity = verifyChinaImageInspection(inspection, receipt.runtimeSha);
  const options = {inspection, verifiedImageIdentity, imageReceipt: receipt, imageReceiptSha256: receiptHash};
  const proof = createChinaImageStorageProof(options);
  assert.equal(JSON.stringify(receipt, null, 2) + '\n', original);
  assert.equal(receipt.imageUnpackedBytes, 8192);
  assert.equal(proof.contentBytes, 8192); assert.equal(proof.unpackedBytes, 1_171_000_000);
  assert.notEqual(proof.unpackedBytes, receipt.imageUnpackedBytes);
  for (const identity of [undefined, {...verifiedImageIdentity, configSha256: hash('different CLI configuration')},
    {...verifiedImageIdentity, rootFsSha256: hash('different CLI filesystem')},
    {...verifiedImageIdentity, imageId: 'sha256:' + 'e'.repeat(64)},
    {...verifiedImageIdentity, platform: 'linux/arm64'},
    {...verifiedImageIdentity, imageUnpackedBytes: inspection.Size + 1},
    {...verifiedImageIdentity, imageUnpackedBytes: undefined},
    {...verifiedImageIdentity, extra: 'unverified'},
  ]) assert.throws(() => createChinaImageStorageProof({...options, verifiedImageIdentity: identity}), /china_image_storage_cli_identity/);
  for (const contentBytes of [undefined, 0, inspection.Size + 1]) {
    assert.throws(() => createChinaImageStorageProof({...options,
      imageReceipt: {...receipt, imageContentBytes: contentBytes}}), /china_image_storage_cli_identity/);
  }
  for (const mutate of [
    value => { value.imageId = 'sha256:' + 'e'.repeat(64); },
    value => { value.archiveSha256 = hash('different archive'); },
    value => { value.archiveBytes++; },
    value => { value.imageReceiptSha256 = hash(JSON.stringify(receipt)); },
    value => { value.configSha256 = hash('different configuration'); },
    value => { value.rootFsSha256 = hash('different filesystem'); },
    value => { value.unpackedBytes = 0; },
    value => { value.totalBytes = value.contentBytes; },
    value => { value.builder.version = '29.8.0'; },
  ]) {
    const bad = structuredClone(proof); mutate(bad);
    assert.throws(() => verifyChinaImageStorageProof(bad, {imageReceipt: receipt, imageReceiptSha256: receiptHash}), /china_image_storage_/);
  }
});

test('missing, incomplete, foreign-platform or inconsistent manifest usage cannot become a capacity measurement', async t => {
  const f = await fixture(t), docker = fakeDocker(f);
  for (const mutate of [
    value => { delete value.Manifests; },
    value => { value.Manifests.push(structuredClone(value.Manifests[0])); },
    value => { value.Manifests[0].Available = false; },
    value => { value.Manifests[0].ImageData.Platform.architecture = 'arm64'; },
    value => { value.Manifests[0].Kind = 'attestation'; },
    value => { value.Manifests[0].ImageData.Size.Unpacked = 0; },
    value => { value.Manifests[0].Size.Total--; },
    value => { value.Manifests[0].Descriptor.digest = 'sha256:' + 'e'.repeat(64); },
    value => { value.Size = 1; },
  ]) {
    const bad = structuredClone(docker.inspection); mutate(bad);
    assert.throws(() => verifyChinaImageStorageInspection(bad, f.options.plan.runtimeSha), /china_image_storage_/);
  }
  docker.inspection.Manifests[0].Available = false;
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute,
    readStorageInspection: docker.readStorageInspection}), /china_image_storage_/);
  await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
});

test('different image identity after load leaves no completed receipt', async t => {
  const f = await fixture(t), docker = fakeDocker(f, {changeRestoredId: true});
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_archive_roundtrip/);
  await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
});

test('an archive modified during the roundtrip cannot receive a receipt', async t => {
  const f = await fixture(t), docker = fakeDocker(f, {onLoad: image => fs.appendFile(image, 'corrupted')});
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_archive_changed/);
  await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
});

test('source changed during the build is refused before exporting the image', async t => {
  const f = await fixture(t), docker = fakeDocker(f, {
    onBuild: () => fs.writeFile(path.join(f.runtimeRoot, 'public.mjs'), 'racing edit\n'),
  });
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_command_failed/);
  assert(!docker.calls.some(args => args[1] === 'save'));
  await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
});

test('a committed private environment file is not allowed into the image context', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.runtimeRoot, '.env.production'), 'PRIVATE_KEY=fixture\n');
  f.commit(); f.options.plan = f.plan(); f.options.pricingPlan = f.plan();
  const docker = fakeDocker(f);
  await assert.rejects(buildChinaReleaseImage({...f.options, execute: docker.execute, readStorageInspection: docker.readStorageInspection}), /china_image_private_input/);
  assert(!docker.calls.some(args => args[0] === 'build'));
  await absent(path.join(f.runnerTemp, 'china-release-build', 'image-receipt.json'));
});
