import {setTimeout as sleep} from 'node:timers/promises';

const origin = 'https://github.com/jeep-jim/AvtoCena.git';
const prefix = ['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules'];
const delays = [1000, 3000];

function pinnedFetch(file, args, options) {
  return file === '/usr/bin/git' && Array.isArray(args) && args.length === 10 && prefix.every((value, i) => args[i] === value)
    && typeof args[7] === 'string' && (/^--depth=(?:[2-9]|1[0-4])$/.test(args[7])
      || args[7] === '--depth=15' && args[9] === 'e0f2adac391f7ef09c0fb468a051154cfaf75671'
      || args[7] === '--depth=16' && args[9] === 'c8781a790678f8fe0483fb57acf5b34833fcc793'
      || args[7] === '--depth=17' && args[9] === '3a7f8bce5018d7efc18fc30c2d3f6fc1f090c1a9')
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
    const command = [...args], settings = {...options, env: {...options.env}};
    for (let attempt = 0; ; attempt++) {
      try { return await execute(file, [...command], {...settings, env: {...settings.env}}); }
      catch (error) {
        if (!transientTransport(error)) throw Error(market + '_checkout_fetch_failed');
        if (attempt >= delays.length) throw Error(market + '_checkout_fetch_transport_exhausted');
        await pause(delays[attempt]);
      }
    }
  };
}
