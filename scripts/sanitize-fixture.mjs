// Articulated by Ayan Bhatia

// Scrub personal text, titles, emails, and UUIDs from a raw API JSON or DOM HTML capture
// so it can be safely committed as a regression fixture under shared/test/fixtures/.
//
// Usage: node scripts/sanitize-fixture.mjs <input> <output>
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/sanitize-fixture.mjs <input.{json,html}> <output.{json,html}>');
  process.exit(1);
}

const raw = readFileSync(inputPath, 'utf8');
const ext = extname(inputPath).toLowerCase();
const uuidMap = new Map();
let uuidCounter = 1;
let textCounter = 1;

const mapUuid = (value) => {
  const key = value.toLowerCase();
  if (/^0{8}-0{4}-(0{4}-0{4}|4000-8000)-0{12}$/.test(key)) return key;
  if (!uuidMap.has(key)) {
    const hex = String(uuidCounter++).padStart(12, '0');
    uuidMap.set(key, `00000000-0000-4000-8000-${hex}`);
  }
  return uuidMap.get(key);
};

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const KEEP_KEYS = new Set(['type', 'sender', 'stop_reason', 'command', 'file_kind', 'status', 'model', 'role', 'rendering_mode', 'mime_type', 'file_type', 'language']);

function scrubJson(value, key, parent) {
  if (typeof value === 'string') {
    if (UUID_RE.test(value)) {
      UUID_RE.lastIndex = 0;
      return value.replace(UUID_RE, mapUuid);
    }
    if (key === 'name' && parent?.type === 'tool_use') return value;
    if (key && KEEP_KEYS.has(key)) return value;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return value;
    if (key === 'file_name') return `file-${textCounter++}.txt`;
    if (key === 'title') return `Sample title ${textCounter++}`;
    if (key === 'name') return `Sample conversation ${textCounter++}`;
    if (key === 'text' || key === 'thinking' || key === 'extracted_content' || key === 'content' || key === 'file_text' || key === 'widget_code' || key === 'old_str' || key === 'new_str') {
      return `Sample content ${textCounter++}`;
    }
    return value.replace(EMAIL_RE, 'user@example.invalid');
  }
  if (Array.isArray(value)) return value.map((item) => scrubJson(item, undefined, undefined));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const nextKey = UUID_RE.test(k) ? ((UUID_RE.lastIndex = 0), mapUuid(k)) : k;
      out[nextKey] = scrubJson(v, k, value);
    }
    return out;
  }
  return value;
}

let output;
if (ext === '.json') {
  const parsed = JSON.parse(raw);
  output = JSON.stringify(scrubJson(parsed, undefined, undefined), null, 2) + '\n';
} else if (ext === '.html') {
  output = raw
    .replace(UUID_RE, mapUuid)
    .replace(EMAIL_RE, 'user@example.invalid')
    .replace(/>([^<>]+)</g, (match, text) => (text.trim() ? `>Sample text ${textCounter++}<` : match));
} else {
  console.error(`Unsupported fixture extension "${ext}". Use .json or .html.`);
  process.exit(1);
}

writeFileSync(outputPath, output, 'utf8');
console.log(`sanitized ${inputPath} -> ${outputPath} (${uuidMap.size} UUIDs remapped, ${textCounter - 1} text slots scrubbed)`);
