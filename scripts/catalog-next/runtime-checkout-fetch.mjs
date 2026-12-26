import {setTimeout as sleep} from 'node:timers/promises';

const origin = 'https://github.com/jeep-jim/AvtoCena.git';
const prefix = ['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules'];
const delays = [1000, 3000];
const diagnosticCategories = new Set(['transport','timeout','missing_revision','denied','storage_full','pack_invalid','unknown']);

// Only public revision identity and fixed classifications leave this module.
// Never attach Git stdout/stderr, command strings, environment or local paths.
export function safeRuntimeCheckoutDiagnostic(value) {
  if (!value || Object.keys(value).sort().join(',') !== 'attempts,category,depth,exitCode,market,runtimeSha,signal,version'
    || value.version !== 1 || !['uae','korea','europe'].includes(value.market)
    || !/^[a-f0-9]{40}$/.test(value.runtimeSha ?? '') || value.runtimeSha === '0'.repeat(40)
    || !Number.isInteger(value.depth) || value.depth < 2 || value.depth > 20
    || value.depth === 20 && value.runtimeSha !== 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
    || value.depth === 19 && value.runtimeSha !== '6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
    || value.depth === 18 && value.runtimeSha !== '9c045ef7a64c26c87da07f2534c66087c259b57d'
    || !Number.isInteger(value.attempts) || value.attempts < 1 || value.attempts > 3
    || !diagnosticCategories.has(value.category)
    || value.exitCode !== null && (!Number.isInteger(value.exitCode) || value.exitCode < 0 || value.exitCode > 255)
    || ![null,'SIGTERM','SIGKILL','SIGINT'].includes(value.signal)) return null;
  return {version:1,market:value.market,runtimeSha:value.runtimeSha,depth:value.depth,attempts:value.attempts,
    category:value.category,exitCode:value.exitCode,signal:value.signal};
}

function checkoutFailure(market, args, error, attempts, transport) {
  const stderr = typeof error?.stderr === 'string' && error.stderr.length <= 65536 ? error.stderr : '';
  let category = transport ? 'transport' : 'unknown';
  if (error?.killed === true || error?.code === 'ETIMEDOUT') category = 'timeout';
  else if (/fatal: (?:remote error: upload-pack: not our ref|couldn't find remote ref) /.test(stderr)) category = 'missing_revision';
  else if (/fatal: (?:Authentication failed|could not read Username)|The requested URL returned error: (?:401|403)/.test(stderr)) category = 'denied';
  else if (/No space left on device/.test(stderr)) category = 'storage_full';
  else if (/fatal: (?:early EOF|invalid index-pack output|pack has bad object)/.test(stderr)) category = 'pack_invalid';
  const failure = Error(market + (transport ? '_checkout_fetch_transport_exhausted' : '_checkout_fetch_failed'));
  failure.checkoutDiagnostic = safeRuntimeCheckoutDiagnostic({version:1,market,runtimeSha:args[9],
    depth:Number(args[7].slice('--depth='.length)),attempts,category,
    exitCode:Number.isInteger(error?.code) && error.code >= 0 && error.code <= 255 ? error.code : null,
    signal:['SIGTERM','SIGKILL','SIGINT'].includes(error?.signal) ? error.signal : null});
  return failure;
}

function pinnedFetch(file, args, options) {
  return file === '/usr/bin/git' && Array.isArray(args) && args.length === 10 && prefix.every((value, i) => args[i] === value)
    && typeof args[7] === 'string' && (/^--depth=(?:[2-9]|1[0-4])$/.test(args[7])
      || args[7] === '--depth=15' && args[9] === 'e0f2adac391f7ef09c0fb468a051154cfaf75671'
      || args[7] === '--depth=16' && args[9] === 'c8781a790678f8fe0483fb57acf5b34833fcc793'
      || args[7] === '--depth=17' && args[9] === 'd473c3d1037ed4607bff533a5102596ba202f5ab'
      || args[7] === '--depth=20' && args[9] === 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
      || args[7] === '--depth=19' && args[9] === '6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
      || args[7] === '--depth=18' && args[9] === '9c045ef7a64c26c87da07f2534c66087c259b57d')
    && args[8] === origin
    && typeof args[9] === 'string' && /^[a-f0-9]{40}$/.test(args[9]) && args[9] !== '0'.repeat(40)
    && typeof options?.cwd === 'string' && options.cwd.startsWith('/')
    && Object.keys(options).sort().join(',') === 'cwd,env,maxBuffer,timeout'
    && options.timeout === 180000 && options.maxBuffer === 32 * 1024 ** 2
    && typeof options.env?.PATH === 'string' && Object.keys(options.env).sort().join(',') === 'GIT_TERMINAL_PROMPT,PATH'
    && options.env.GIT_TERMINAL_PROMPT === '0';
}

// Require a complete Git transport diagnostic. An interrupted process, a
// partial pack, a bare EOF or a remote's free-form message proves nothing.
function transientTransport(error) {
  if (![1,128].includes(error?.code) || error.signal !== null || error.killed !== false || error.stdout !== ''
    || typeof error.stderr !== 'string' || error.stderr.length > 2048) return false;
  const [line, ...rest] = error.stderr.replace(/\r?\n$/, '').split(/\r?\n/);
  const unavailable = "fatal: unable to access '" + origin + "/': ";
  const timeout = /^Operation timed out after \d+ milliseconds with \d+ (?:out of \d+ )?bytes received$/;
  if (line.startsWith(unavailable) && !rest.length) {
    const reason = line.slice(unavailable.length);
    return /^The requested URL returned error: (?:408|502|503|504)$/.test(reason)
      || reason === 'Recv failure: Connection reset by peer' || reason === 'Connection timed out'
      || /^Failed to connect to github\.com port 443 after \d+ ms: (?:Connection timed out|Timeout was reached)$/.test(reason)
      || timeout.test(reason);
  }
  // Git can report a partial HTTP body followed by a local pack error.
  // Require the entire well-known transport sequence, never a bare EOF.
  if (/^error: RPC failed; curl (?:18 (?:transfer closed with outstanding read data remaining|end of response with [0-9]+ bytes missing)|56 GnuTLS recv error \(-110\): The TLS connection was non-properly terminated\.|92 HTTP\/2 stream [0-9]+ was not closed cleanly: (?:CANCEL \(err 8\)|INTERNAL_ERROR \(err 2\)))$/.test(line)
      && rest.length===4 && /^error: [0-9]+ bytes of body are still expected$/.test(rest[0])
      && rest[1]==='fetch-pack: unexpected disconnect while reading sideband packet'
      && rest[2]==='fatal: early EOF' && rest[3]==='fatal: fetch-pack: invalid index-pack output') return true;
  const rpc = 'error: RPC failed; curl ';
  if (!line.startsWith(rpc) || rest.length > 1 || (rest.length && rest[0] !== 'fatal: the remote end hung up unexpectedly'))
    return false;
  const reason = line.slice(rpc.length);
  return reason === '56 Recv failure: Connection reset by peer'
    || reason.startsWith('28 ') && timeout.test(reason.slice(3))
    || /^92 HTTP\/2 stream \d+ was not closed cleanly: INTERNAL_ERROR \(err 2\)$/.test(reason);
}

/** Only the three market checkout modules use this executor. Their original
 * detached checkout, source proofs, diff and dependency checks still follow. */
export function runtimeCheckoutExecutor(market, execute, pause = sleep) {
  if (!['uae','korea','europe'].includes(market)) throw Error('checkout_market');
  return async (file, args, options) => {
    if (!pinnedFetch(file, args, options)) return execute(file, args, options);
    const command = [...args], settings = {...options, timeout:360000, env: {...options.env}};
    for (let attempt = 0; ; attempt++) {
      try { return await execute(file, [...command], {...settings, env: {...settings.env}}); }
      catch (error) {
        if (!transientTransport(error)) throw checkoutFailure(market,command,error,attempt + 1,false);
        if (attempt >= delays.length) throw checkoutFailure(market,command,error,attempt + 1,true);
        await pause(delays[attempt]);
      }
    }
  };
}
