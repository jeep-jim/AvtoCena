// Preloaded only in isolated fixture/Next processes. No application code or
// HTTP response is substituted; sockets and fetch may reach loopback only.
import net from 'node:net';
import dns from 'node:dns';
import {syncBuiltinESMExports} from 'node:module';

const allowed=host=>!host||['localhost','127.0.0.1','::1','[::1]'].includes(String(host).toLowerCase());
const denied=()=>{const error=new Error('korea_fullpage_external_network_blocked');error.code='ENETUNREACH';throw error;};
const originalConnect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
  const normalized=Array.isArray(args[0])?args[0]:args;
  const first=normalized[0];let host;
  if(first&&typeof first==='object')host=first.host||first.hostname;
  else if(typeof first==='number'||typeof first==='string'&&/^\d+$/.test(first))
    host=typeof normalized[1]==='string'?normalized[1]:undefined;
  if(!allowed(host))denied();
  return originalConnect.apply(this,args);
};
const originalLookup=dns.lookup;
dns.lookup=function(host,...args){if(!allowed(host))denied();return originalLookup.call(this,host,...args);};
const originalFetch=globalThis.fetch;
globalThis.fetch=function(input,init){
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(!['http:','https:'].includes(url.protocol)||!allowed(url.hostname))denied();
  return originalFetch.call(this,input,init);
};
syncBuiltinESMExports();
