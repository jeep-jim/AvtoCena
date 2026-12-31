import { readFileSync } from 'node:fs';

const registry = JSON.parse(readFileSync(new URL('./web-readers.json', import.meta.url), 'utf8'));
export const contract = registry.contract;
export const compatible = Object.freeze([...registry.compatible]);
const revisions = [contract, ...compatible];
if (!Array.isArray(registry.compatible) || new Set(revisions).size !== revisions.length ||
    revisions.some(id => typeof id !== 'string' || !/^[a-f0-9]{40}$/.test(id))) {
  throw Error('invalid_web_reader_registry');
}

// Standalone host programs are sent over stdin. Expand the reviewed multi-reader
// list before hashing the transport payload. Never alias the live release ID.
export function bindReaders(program) {
  const anchor = "'" + contract + "',";
  const parts = program.toString('utf8').split(anchor);
  if (parts.length !== 2) throw Error('web_reader_contract_anchor');
  return Buffer.from(parts.join(revisions.map(id => "'" + id + "',").join('')));
}
