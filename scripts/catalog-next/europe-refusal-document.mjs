import { isIP } from 'node:net';

/** A small text extractor for an already received public error document. It
 * never renders HTML, executes scripts, reads headers, or follows links. This
 * is not a general-purpose anonymizer for private feeds or customer records.
 * Visibility is limited to the markup and explicit hidden/inline-style flags;
 * external stylesheets are deliberately not fetched or interpreted.
 */
export const EUROPE_REFUSAL_DOCUMENT_LIMITS = Object.freeze({ inputBytes: 65536, titleCharacters: 160, totalCharacters: 1200 });
const ENTITIES = Object.freeze({
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  tab: '\t', newline: '\n', colon: ':', sol: '/', bsol: '\\', period: '.', commat: '@',
  num: '#', percnt: '%', quest: '?', equals: '=', lowbar: '_', hyphen: '-', minus: '-',
  ndash: '–', mdash: '—', semi: ';', comma: ',', excl: '!', plus: '+', vert: '|',
  lpar: '(', rpar: ')', lsqb: '[', rsqb: ']', lcub: '{', rcub: '}',
  copy: '©', reg: '®', hellip: '…', auml: 'ä', ouml: 'ö', uuml: 'ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', agrave: 'à', acirc: 'â', ecirc: 'ê', ccedil: 'ç',
  lrm: '', rlm: '', zwnj: '', zwj: '', zerowidthspace: '',
});
function decodeEntities(value) {
  for (let pass = 0; pass < 3; pass++) {
    const next = value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);?/gi, (_, entity) => {
      if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()] ?? ' ';
      const hex = entity[1]?.toLowerCase() === 'x';
      const point = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : ' ';
    });
    if (next === value) break;
    value = next;
  }
  return value;
}

const RAW_HIDDEN = new Set(['script', 'style', 'iframe', 'xmp', 'noembed', 'noframes', 'textarea']);
const HIDDEN_ELEMENTS = new Set(['template', 'svg', 'math', 'object', 'select']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'div', 'dl', 'dt', 'dd', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'td', 'th', 'tr', 'ul']);

function hiddenAttributes(attributes) {
  for (const match of attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    const name = match[1].toLowerCase();
    const value = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '').trim().toLowerCase();
    if (name === 'hidden' || (name === 'aria-hidden' && value === 'true')) return true;
    if (name === 'style' && /(?:^|;)\s*(?:display\s*:\s*none\b|visibility\s*:\s*(?:hidden|collapse)\b|content-visibility\s*:\s*hidden\b|opacity\s*:\s*0(?:\s|;|!|$))/.test(value.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ''))) return true;
  }
  return false;
}

function documentText(html) {
  const stack = [], title = [], text = [];
  let cursor = 0;
  const emit = value => {
    if (stack.some(item => item.hidden)) return;
    if (stack.some(item => item.name === 'title')) title.push(value);
    else if (!stack.some(item => item.name === 'head')) text.push(value);
  };
  while (cursor < html.length) {
    const start = html.indexOf('<', cursor);
    if (start === -1) { emit(html.slice(cursor)); break; }
    emit(html.slice(cursor, start));
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      cursor = end < 0 ? html.length : end + 3;
      continue;
    }
    let end = start + 1, quote = '';
    for (; end < html.length; end++) {
      const char = html[end];
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '>') break;
    }
    // A truncated tag/attribute cannot contribute its tail to human text.
    if (end === html.length) break;
    const tag = html.slice(start + 1, end);
    cursor = end + 1;
    const match = tag.match(/^\s*(\/?)\s*([a-z][a-z\d:-]*)\b/i);
    if (!match) continue;
    const name = match[2].toLowerCase();
    if (match[1]) {
      for (let index = stack.length - 1; index >= 0; index--) {
        if (stack[index].name === name) { stack.length = index; break; }
      }
      if (BLOCK.has(name)) emit(' ');
      continue;
    }
    if (RAW_HIDDEN.has(name)) {
      const close = new RegExp(`</\\s*${name}\\b[^>]*>`, 'ig');
      close.lastIndex = cursor;
      const found = close.exec(html);
      cursor = found ? close.lastIndex : html.length;
      continue;
    }
    if (BLOCK.has(name)) emit(' ');
    if (!VOID.has(name)) stack.push({ name, hidden: HIDDEN_ELEMENTS.has(name) || hiddenAttributes(tag.slice(match[0].length)) });
  }
  return { title: title.join(''), text: text.join('') };
}

function sanitize(value) {
  let text = decodeEntities(value).normalize('NFKC')
    .replace(/[\p{Cf}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '');
  // Inline text nodes are joined before these passes, so a span cannot split
  // an address into individually harmless-looking fragments.
  text = text.replace(/\b[\p{L}\p{N}.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}\b/gu, '[email]');
  text = text.replace(/(?:\b(?:https?|ftp|wss?|file):\/\/|\/\/)\[[^\]\s]+\](?::\d+)?[^\s<>"'()\[\]{}]*/gi, '[url]');
  text = text.replace(/(?:\b(?:https?|ftp|wss?|file):\/\/|\/\/|\bwww\.)[^\s<>"'()\[\]{}]+/gi, '[url]');
  text = text.replace(/\b(?:mailto|data|javascript):[^\s<>"']+/gi, '[url]');
  text = text.replace(/\[?(?:[a-f\d]{0,4}:){2,}[a-f\d:.]*(?:%[a-z\d_.~-]+)?\]?/gi, match => {
    const candidate = match.replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (isIP(candidate) === 6) return '[ip]';
    // A label may touch the address, e.g. IP:2001:db8::1.
    return candidate.startsWith(':') && !candidate.startsWith('::') && isIP(candidate.slice(1)) === 6 ? ':[ip]' : match;
  });
  text = text.replace(/(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/g, match => isIP(match) === 4 ? '[ip]' : match);
  text = text.replace(/\b(?:[a-z\d](?:[a-z\d-]{0,62}[a-z\d])?\.)+[a-z]{2,63}(?::\d+)?(?:\/[^\s<>"'()\[\]{}]*)?/gi, '[url]');
  text = text.replace(/(?<![\w])(?:\/[\w%?][^\s<>"'()\[\]{}]*|\?[a-z\d_%-]+=\S+)/gi, '[url]');
  text = text.replace(/\b((?:(?:request|trace|incident|session|correlation|transaction|client|ray)[ _-]*(?:id)?|reference|token|cookie|authorization|api[ _-]*key))["']?\s*[:=#]\s*["']?[^\s<>"',;]+/gi, '$1: [redacted]');
  text = text.replace(/\b[a-f\d]{12,}\b/gi, '[redacted]')
    .replace(/[\p{L}\p{N}_+./=:%-]{24,}/gu, '[redacted]')
    .replace(/\b\d{8,}\b/g, '[redacted]');
  return text.replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

function clip(value, maximum) {
  return value.slice(0, maximum).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

/** Caller supplies only a public refusal response, never a private feed. The
 * bounds describe these supplied bytes; the caller separately knows whether
 * transport delivered a complete response or only a prefix. */
export function describeEuropeRefusalDocument(bytes) {
  if (!(bytes instanceof Uint8Array)) throw Error('europe_refusal_document_bytes');
  const prefix = Uint8Array.prototype.subarray.call(bytes, 0, EUROPE_REFUSAL_DOCUMENT_LIMITS.inputBytes);
  let html, utf8Valid = true;
  try { html = new TextDecoder('utf-8', { fatal: true }).decode(prefix); }
  catch { html = new TextDecoder('utf-8').decode(prefix); utf8Valid = false; }
  const raw = documentText(html);
  const titleText = sanitize(raw.title), bodyText = sanitize(raw.text);
  const title = clip(titleText, EUROPE_REFUSAL_DOCUMENT_LIMITS.titleCharacters);
  const text = clip(bodyText, EUROPE_REFUSAL_DOCUMENT_LIMITS.totalCharacters - title.length);
  return Object.freeze({
    title: title || null, text,
    inputTruncated: bytes.byteLength > prefix.byteLength,
    textTruncated: titleText.length > title.length || bodyText.length > text.length,
    utf8Valid,
  });
}
