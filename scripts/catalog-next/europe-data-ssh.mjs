import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (v,c) => { if (!v) throw Error('europe_ssh_' + c); };
const quote = value => "'" + value.replaceAll("'","'\\''") + "'";
const methods = new Set(['init','resume','upload','finish','publish','verify','rollback','observe','verify_reference','retire','pins','close']);
const CHUNK = 4 * 1024 ** 2;
const STARTUP_ISSUES = new Set(['access_denied','host_identity','invalid_key','connect_timeout','connect_refused',
  'network_unreachable','peer_closed','unknown']);

function startupIssue(part) {
  const message=String(part);
  if (/permission denied/i.test(message)) return 'access_denied';
  if (/host key|identification has changed/i.test(message)) return 'host_identity';
  if (/bad permissions|invalid format/i.test(message)) return 'invalid_key';
  if (/connection timed out|operation timed out/i.test(message)) return 'connect_timeout';
  if (/connection refused/i.test(message)) return 'connect_refused';
  if (/network is unreachable|no route to host/i.test(message)) return 'network_unreachable';
  if (/connection closed|connection reset/i.test(message)) return 'peer_closed';
  return null;
}

export function safeEuropeSshStartupDiagnostic(value) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3
      || !Number.isInteger(value.attempts) || value.attempts < 1 || value.attempts > 3
      || !STARTUP_ISSUES.has(value.issue)
      || !(value.exitCode === null || Number.isInteger(value.exitCode) && value.exitCode >= 0 && value.exitCode <= 255)) return undefined;
  return {attempts:value.attempts,issue:value.issue,exitCode:value.exitCode};
}

export class EuropeDataSshSession {
  constructor(child) {
    this.child = child; this.sequence = 0; this.pending = null; this.buffer = ''; this.failure = null;
    this.ready = new Promise((resolve,reject) => { this.readyResolve = resolve; this.readyReject = reject; });
    this.ready.catch(() => {});
    this.exitCode = null;
    this.exited = new Promise(resolve => child.once('close',code => {
      this.exitCode = code;
      this.fail(Error('europe_ssh_closed'));
      resolve(code);
    }));
    child.once('error',() => this.fail(Error('europe_ssh_start')));
    child.stdin.on('error',() => this.fail(Error('europe_ssh_input')));
    child.stderr.on('data',() => {});
    child.stdout.on('data',part => {
      this.buffer += part.toString('utf8');
      if (Buffer.byteLength(this.buffer) > 2 * 1024 ** 2) return this.abort(Error('europe_ssh_output_size'));
      let index;
      while ((index = this.buffer.indexOf('\n')) >= 0) {
        const raw = this.buffer.slice(0,index); this.buffer = this.buffer.slice(index + 1);
        try {
          const row = JSON.parse(raw);
          if (row.version === 1 && row.kind === 'europe-host-ready-v1' && Object.keys(row).length === 2) {
            need(!this.isReady,'duplicate_ready'); this.isReady = true; this.readyResolve(); continue;
          }
          need(this.pending && row.id === this.pending.id && typeof row.ok === 'boolean','protocol');
          const pending = this.pending; this.pending = null; clearTimeout(pending.timer);
          if (row.ok) pending.resolve(row.result);
          else pending.reject(Error(/^europe_host_[a-z0-9_]+$/.test(row.error ?? '') ? row.error : 'europe_ssh_remote'));
        } catch { this.abort(Error('europe_ssh_protocol')); }
      }
    });
  }
  fail(error) {
    this.failure ??= error; this.readyReject(this.failure);
    if (this.pending) { clearTimeout(this.pending.timer); this.pending.reject(this.failure); this.pending = null; }
  }
  abort(error = Error('europe_ssh_aborted')) { this.fail(error); this.child.stdin.destroy(); this.child.kill('SIGTERM'); }
  async write(bytes) {
    need(!this.failure,'closed');
    await new Promise((resolve,reject) => this.child.stdin.write(bytes,error => error ? reject(Error('europe_ssh_write')) : resolve()));
  }
  async call(method,params = {},bytes) {
    need(this.isReady && !this.pending && !this.failure && methods.has(method),'sequence');
    need(bytes === undefined || method === 'upload' && Buffer.isBuffer(bytes) && bytes.length <= CHUNK,'upload');
    const id = ++this.sequence;
    const result = new Promise((resolve,reject) => {
      // Resuming can require rehashing several GiB of already-staged SQLite.
      // Verification can perform two health checks and two Docker lookups
      // per check around a cold catalog GET. Keep the outer SSH deadline
      // above their combined response windows. Never replay a write.
      const minutes = method === 'finish' ? 30 : ['init','resume'].includes(method) ? 10 : method === 'upload' ? 5
        : ['verify','verify_reference'].includes(method) ? 9 : ['observe','publish'].includes(method) ? 6 : 2;
      const timer = setTimeout(() => this.abort(Error('europe_ssh_timeout')),minutes * 60000);
      this.pending = {id,resolve,reject,timer};
    });
    result.catch(() => {});
    try {
      await this.write(Buffer.from(JSON.stringify({id,method,params}) + '\n'));
      if (bytes) await this.write(bytes);
      return await result;
    } catch (error) { error.hostMethod = method; this.abort(error); throw error; }
  }
  async upload(name,filename,descriptor,{assertAuthority = async () => {},onProgress = () => {}} = {}) {
    const before = await fs.lstat(filename);
    need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && before.size === descriptor.bytes,'file');
    const digest = createHash('sha256'); let offset = 0, observed = Date.now();
    for await (const raw of createReadStream(filename,{highWaterMark:CHUNK})) {
      await assertAuthority();
      const response = await this.call('upload',{name,offset,bytes:raw.length,sha256:hash(raw)},raw);
      digest.update(raw); offset += raw.length;
      need(response.name === name && response.receivedBytes === offset && response.complete === (offset === descriptor.bytes),'upload_readback');
      if (Date.now() - observed >= 30000 || offset === descriptor.bytes) {
        observed = Date.now(); onProgress({phase:'europe_host_upload',file:name,receivedBytes:offset,expectedBytes:descriptor.bytes});
      }
    }
    const after = await fs.lstat(filename);
    need(offset === descriptor.bytes && digest.digest('hex') === descriptor.sha256 &&
      before.dev === after.dev && before.ino === after.ino && before.size === after.size
      && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,'file_changed');
  }
  async close() {
    if (this.failure) { this.abort(); return; }
    await this.call('close'); this.child.stdin.end(); need(await this.exited === 0,'exit');
  }
}

/** Pinned host, exact committed Python bytes, no shell interpolation of file
 * names, credentials, supplier data or operation parameters. */
export async function openEuropeDataSsh({root,directory,privateKey = process.env.SSH_PRIVATE_KEY,spawnImpl = spawn} = {}) {
  const known = path.join(root,'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known)) === 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c','host_pin');
  need(typeof privateKey === 'string' && privateKey.length > 0,'key_missing');
  const key = path.join(directory,'europe-ssh-key');
  await fs.writeFile(key,privateKey + '\n',{mode:0o600,flag:'wx'});
  const program = await fs.readFile(path.join(root,'scripts/catalog-next/europe-data-host.py'));
  const bootstrap = `import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-europe-controller>','exec'))`;
  const command = '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c ' + quote(bootstrap);
  // Compress the single authenticated file stream in transit. File and
  // chunk hashes, offsets and acknowledgements still refer to original bytes.
  const args = ['-F','/dev/null','-T','-C','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes',
    '-o','ForwardAgent=no','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile=' + known,
    '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no','-o','ConnectTimeout=10','-o','ConnectionAttempts=2',
    '-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
    'root@151.248.113.177',command];
  try {
    for(let attempt=1; ;attempt++){
      const child = spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
      const session = new EuropeDataSshSession(child);
      const timer = setTimeout(() => session.abort(Error('europe_ssh_start_timeout')),30000);
      let denied=false,issue='unknown';
      const guard=part=>{
        const observed=startupIssue(part);
        if (['access_denied','host_identity','invalid_key'].includes(observed)) {
          denied=true;
          issue=observed;
        } else if (observed && !denied) issue=observed;
      };
      child.stderr.on('data',guard);
      try {
        await session.write(program);
        await session.ready;
        return session;
      } catch(error) {
        session.abort(error);
        const recordStartupFailure=()=>{
          if(!session.isReady && session.sequence===0) {
            const diagnostic=safeEuropeSshStartupDiagnostic({attempts:attempt,issue,exitCode:session.exitCode});
            if(diagnostic) error.startupDiagnostic=diagnostic;
          }
          return error;
        };
        // No RPC may be replayed. Only reconnect before a ready frame and before any command.
        if(attempt>=3 || session.isReady || session.sequence!==0 || session.buffer ||
           !['europe_ssh_closed','europe_ssh_input','europe_ssh_write','europe_ssh_start_timeout'].includes(error?.message)) throw recordStartupFailure();
        let deadline;
        try {
          const stopped=await Promise.race([session.exited.then(()=>true),new Promise(resolve=>{deadline=setTimeout(()=>resolve(false),3000);})]);
          if(!stopped || denied || session.isReady || session.buffer) throw recordStartupFailure();
        } finally {clearTimeout(deadline);}
        await new Promise(resolve=>setTimeout(resolve,attempt*2000));
      } finally {
        clearTimeout(timer);
        child.stderr.removeListener('data',guard);
      }
    }
  } finally { await fs.rm(key,{force:true}); }
}
