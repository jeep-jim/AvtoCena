import test from 'node:test';
import assert from 'node:assert/strict';
import {runtimeCheckoutExecutor,safeRuntimeCheckoutDiagnostic} from '../scripts/catalog-next/runtime-checkout-fetch.mjs';

const git = '/usr/bin/git', origin = 'https://github.com/jeep-jim/AvtoCena.git';
const args = ['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
  '--depth=14',origin,'a'.repeat(40)];
const options = {cwd:'/tmp/checkout', env:{PATH:'/usr/bin',GIT_TERMINAL_PROMPT:'0'},maxBuffer:32*1024**2,timeout:180000};
const fatal = "fatal: unable to access '" + origin + "/': ";
const rpc = 'error: RPC failed; curl 56 Recv failure: Connection reset by peer';
const failure = (stderr = rpc) => Object.assign(Error('private command detail'), {code:128, signal:null, killed:false,
  stdout:'', stderr:stderr + '\n'});

for (const market of ['uae','korea','europe']) {
  test(market + ' repeats only the same public revision fetch and returns the verified command output', async () => {
    const calls = [], delays = [], result = {stdout:'revision data'};
    const run = runtimeCheckoutExecutor(market, async (...call) => {
      calls.push(structuredClone(call));
      if (calls.length === 1) throw failure(fatal + 'The requested URL returned error: 503');
      if (calls.length === 2) throw failure(rpc);
      return result;
    }, async ms => delays.push(ms));
    assert.equal(await run(git, args, options), result);
    assert.deepEqual(delays, [1000,3000]);
    assert.deepEqual(calls, Array(3).fill([git,args,{...options,timeout:360000}]));
  });

  test(market + ' permits the extra generation of history only on the reviewed successor', async () => {
    const revision = 'e0f2adac391f7ef09c0fb468a051154cfaf75671';
    const exact = args.with(7,'--depth=15').with(9,revision);
    let calls = 0;
    const run = runtimeCheckoutExecutor(market, async () => {
      if (++calls !== 2) throw failure();
      return 'ok';
    }, async () => {});
    assert.equal(await run(git,exact,options),'ok');
    assert.equal(calls,2);
    await assert.rejects(run(git,exact.with(7,'--depth=16'),options),/private command detail/);
    assert.equal(calls,3);
  });

  test(market + ' stops after two retries, returning one safe diagnostic', async () => {
    let count = 0;
    const run = runtimeCheckoutExecutor(market, async () => {
      count++;
      throw failure(fatal + 'Failed to connect to github.com port 443 after 1234 ms: Connection timed out');
    }, async () => {});
    await assert.rejects(run(git,args,options), {message:market + '_checkout_fetch_transport_exhausted'});
    assert.equal(count,3);
  });
}

test('a different command, extra flag, remote, revision, environment or npm runs once and retains its original error', async () => {
  const changed = (i, value) => args.with(i, value);
  const commands = [
    ['git',args], ['npm',['ci','--no-audit','--no-fund']], [git,['checkout','--quiet','--detach',args[9]]],
    [git,['rev-parse','HEAD^{tree}']], [git,['diff','--quiet','--no-ext-diff','HEAD','--']],
    [git,['worktree','add','--quiet','--detach','fixture',args[9]]], [git,[...args,'--force']],
    [git,changed(1,'credential.helper=custom')], [git,changed(3,'http.extraheader=x')], [git,changed(6,'--recurse-submodules')],
    [git,changed(7,'--depth=15')], [git,changed(8,origin + '.other')], [git,changed(8,origin.toLowerCase())],
    [git,changed(9,'main')], [git,changed(9,'a'.repeat(39))], [git,changed(9,'0'.repeat(40))],
    [git,args,{...options,shell:true}], [git,args,{...options,env:{...options.env,GIT_ASKPASS:'custom'}}],
  ];
  for (const [file, argv, config = options] of commands) {
    let count = 0;
    const error = failure();
    const run = runtimeCheckoutExecutor('uae', async (...call) => {
      count++;
      assert.deepEqual(call,[file,argv,config]);
      throw error;
    }, () => assert.fail('unexpected delay'));
    await assert.rejects(run(file,argv,config), reason => reason === error);
    assert.equal(count,1);
  }
});

test('unconfirmed, denied, corrupt, interrupted or mixed fetch failures never qualify', async () => {
  const errors = ['', 'fatal: early EOF', 'fatal: bad object', 'fatal: the remote end hung up unexpectedly',
    'error: RPC failed; HTTP 401', 'remote: ' + rpc, 'fatal: invalid index-pack output\n' + rpc,
    rpc + '\nfatal: early EOF', rpc + '\nfatal: authentication failed', fatal + 'SSL certificate problem',
    fatal + 'Could not resolve host: github.com', fatal.replace('github.com','other.example') + 'Connection timed out',
    ...[401,403,404,429,500].map(code => fatal + 'The requested URL returned error: ' + code)].map(failure);
  for (const extra of [{code:0},{code:'ETIMEDOUT'},{code:'ENOENT'},{killed:true},{signal:'SIGTERM'},
    {stdout:'unexpected'},{stderr:Buffer.from(rpc)}]) errors.push(Object.assign(failure(),extra));
  for (const error of errors) {
    let count = 0;
    const run = runtimeCheckoutExecutor('uae', async () => { count++; throw error; }, () => assert.fail('unexpected delay'));
    await assert.rejects(run(git,args,options), {message:'uae_checkout_fetch_failed'});
    assert.equal(count,1);
  }
});

test('a permanent failure ends retries immediately and later validation errors remain terminal', async () => {
  let calls = 0;
  const run = runtimeCheckoutExecutor('korea', async () => {
    calls++;
    throw calls === 1 ? failure() : failure('fatal: Authentication failed');
  }, async () => {});
  await assert.rejects(run(git,args,options), {message:'korea_checkout_fetch_failed'});
  assert.equal(calls,2);
  const observed = [];
  const verify = runtimeCheckoutExecutor('europe', async (file, argv) => {
    observed.push(argv[0]);
    if (observed.length === 1) throw failure();
    if (argv[0] === 'diff') throw Error('checkout_changed');
    return {stdout:''};
  }, async () => {});
  await verify(git,args.with(7,'--depth=2'),options);
  await assert.rejects(verify(git,['diff','--quiet','HEAD','--'],options), {message:'checkout_changed'});
  assert.deepEqual(observed,['-c','-c','diff']);
});

test('failed public checkout exposes its pinned revision and bounded diagnosis without raw command output', async () => {
  const samples = [
    ['fatal: remote error: upload-pack: not our ref ' + args[9], 'missing_revision'],
    ['fatal: Authentication failed for https://secret@github.com', 'denied'],
    ['fatal: write error: No space left on device /private/path', 'storage_full'],
    ['fatal: early EOF\nprivate supplier data', 'pack_invalid'],
    ['unrecognised diagnostic with token=secret', 'unknown'],
  ];
  for (const [stderr,category] of samples) {
    let calls = 0;
    const run = runtimeCheckoutExecutor('uae',async () => { calls++; throw failure(stderr); },() => assert.fail('no retry'));
    await assert.rejects(run(git,args,options),error => {
      assert.equal(error.message,'uae_checkout_fetch_failed');
      assert.deepEqual(safeRuntimeCheckoutDiagnostic(error.checkoutDiagnostic),{version:1,market:'uae',
        runtimeSha:args[9],depth:14,attempts:1,category,exitCode:128,signal:null});
      assert.doesNotMatch(JSON.stringify(error),/secret|private|stdout|stderr|cwd|PATH/);
      return true;
    });
    assert.equal(calls,1);
  }
});

test('diagnostic retains terminal attempt and process timeout while malformed projections are discarded', async () => {
  let count = 0;
  const run = runtimeCheckoutExecutor('europe',async () => { count++; throw failure(); },async () => {});
  let diagnostic;
  await assert.rejects(run(git,args,options),error => {
    diagnostic = error.checkoutDiagnostic;
    assert.equal(diagnostic.attempts,3);
    assert.equal(diagnostic.category,'transport');
    return true;
  });
  assert.equal(count,3);
  for (const edit of [{stderr:'private'}, {runtimeSha:'main'}, {category:'private diagnostic'},
    {attempts:4}, {depth:18}, {signal:'private'}, {exitCode:'ETIMEDOUT'}, {market:'china'}])
    assert.equal(safeRuntimeCheckoutDiagnostic({...diagnostic,...edit}),null);
  const timeout = runtimeCheckoutExecutor('korea',async () => {
    throw Object.assign(failure('private stderr'),{killed:true,signal:'SIGTERM',code:null});
  },() => assert.fail('timeout is not retried'));
  await assert.rejects(timeout(git,args,options),error => {
    assert.equal(error.checkoutDiagnostic.category,'timeout');
    assert.equal(error.checkoutDiagnostic.signal,'SIGTERM');
    assert.equal(error.checkoutDiagnostic.exitCode,null);
    return true;
  });
});

test('retries a complete truncated HTTP response but not a partial or mixed error',async()=>{
 const msg=['error: RPC failed; curl 18 end of response with 900 bytes missing',
  'error: 900 bytes of body are still expected','fetch-pack: unexpected disconnect while reading sideband packet',
  'fatal: early EOF','fatal: fetch-pack: invalid index-pack output'].join('\n');
 for(const market of ['korea','uae','europe']){
  for(const detail of [msg,msg+'\nfatal: Authentication failed',msg.slice(msg.indexOf('\n')+1)]){
   let calls=0;
   const run=runtimeCheckoutExecutor(market,async()=>{if(++calls===1)throw failure(detail);return 'ok'},async()=>{});
   if(detail===msg)assert.equal(await run(git,args,options),'ok');
   else await assert.rejects(run(git,args,options));
   assert.equal(calls,detail===msg?2:1);
  }
 }
});

test('extra time only for exact pinned fetches, original command budget remains unchanged',async()=>{
  const seen=[];
  const run=runtimeCheckoutExecutor('uae',async (file,command,settings)=>seen.push(settings.timeout));
  await run(git,args,options);
  await run(git,['diff','--quiet','HEAD','--'],options);
  assert.deepEqual(seen,[360000,180000]);
  assert.equal(options.timeout,180000);
});
