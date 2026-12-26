// Articulated by Ayan Bhatia

// A local HTTPS server that behaves like the parts of claude.ai the extension talks to, so the REAL built extension
// can be tested in a REAL browser: page HTML, the conversation API, the usage API, SSE and protobuf reply streams,
// and 429s. Tests change behaviour through the returned `state` object.
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const FIXTURES = resolve(here, '../../shared/test/fixtures');
export const fx = (n) => readFileSync(join(FIXTURES, n), 'utf8').replace(/\r\n/g, '\n'); // CRLF-safe on Windows
export const ORG = '0aaaaaaa-1111-2222-3333-444444444444';
export const CID = '123e4567-e89b-12d3-a456-426614174000';
export const CHAT_URL = `https://claude.ai/chat/${CID}`;
// two more conversations so bulk export has something to bulk; they reuse the fixture's messages under other titles
export const EXTRA = [
  { id: '22222222-2222-4222-8222-222222222222', name: 'Rust lifetimes deep dive' },
  { id: '33333333-3333-4333-8333-333333333333', name: 'Sourdough starter tips' },
];
export const strip = (s) => s.replace(/^exported_at: .*\n/m, '');
export const inMin = (m) => new Date(Date.now() + m * 60_000).toISOString();
export const soon = (m) => Math.floor((Date.now() + m * 60_000) / 1000);

// ---- protobuf frames in the layout claude.ai's newer transport uses for limit windows
const varint = (n) => { const o = []; while (n >= 128) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
const tag = (num, wire) => varint(num * 8 + wire);
const ld = (num, b) => [...tag(num, 2), ...varint(b.length), ...b];
const vi = (num, v) => [...tag(num, 0), ...varint(v)];
const dbl = (num, v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return [...tag(num, 1), ...b]; };
const str = (num, t) => ld(num, [...Buffer.from(t)]);
const win = (label, reset, util) => ld(13, [...str(1, label), ...ld(2, [...vi(1, 1), ...ld(2, vi(1, reset)), ...dbl(3, util)])]);
export const frame = (flags, payload) => Buffer.from([flags, 0, 0, (payload.length >> 8) & 255, payload.length & 255, ...payload]);
export function timelineWithLimits(util5, util7) {
  const limits = frame(0, Buffer.from(ld(1, [...ld(4, [...vi(1, 1), ...str(9, 'five_hour'), ...win('5h', soon(40), util5), ...win('7d', soon(2 * 24 * 60), util7)])])));
  return Buffer.concat([frame(1, Buffer.alloc(60, 7)), limits, frame(2, Buffer.from('{}'))]);
}

export async function startFakeClaude({ port = Number(process.env.FAKE_PORT ?? 8443) } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-claude-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=claude.ai', '-addext', 'subjectAltName=DNS:claude.ai'], { stdio: 'ignore' });
  const domHtml = fx('chat-v1.html');
  const apiJson = fx('api-conversation.json');
  const state = {
    apiMode: 'ok',
    usage: { five_hour: { utilization: 33, resets_at: inMin(72) }, seven_day: { utilization: 24, resets_at: inMin(2 * 24 * 60) } },
    completion: null,
    timeline: Buffer.alloc(0),
    requests: [],
    /** conversation ids that answer 404, to test failure reporting */
    failIds: new Set(),
    /** bumps a conversation's updated_at, to test "only changed" sync */
    updated: {},
  };
  const titleOf = (id) => (id === CID ? JSON.parse(apiJson).name : EXTRA.find((e) => e.id === id)?.name);
  const listJson = () => JSON.stringify([{ id: CID, name: titleOf(CID) }, ...EXTRA].map((c) => ({ uuid: c.id, name: c.name ?? titleOf(c.id), model: 'claude-sonnet-4-5', created_at: '2026-12-01T09:00:00Z', updated_at: state.updated[c.id] ?? '2026-12-02T09:30:00Z', is_starred: false })));
  const server = https.createServer({ key: readFileSync(join(dir, 'k.pem')), cert: readFileSync(join(dir, 'c.pem')) }, (req, res) => {
    const u = new URL(req.url, 'https://claude.ai');
    const p = u.pathname;
    state.requests.push(`${req.method} ${p}`);
    const send = (status, type, body, headers = {}) => { res.writeHead(status, { 'content-type': type, ...headers }); res.end(body); };
    req.resume();
    if (p === `/api/organizations/${ORG}/chat_conversations`) return send(200, 'application/json', listJson());
    const conv = new RegExp(`^/api/organizations/${ORG}/chat_conversations/([0-9a-f-]{36})$`).exec(p);
    if (conv) {
      const id = conv[1];
      if (state.failIds.has(id) || titleOf(id) === undefined) return send(404, 'application/json', '{}');
      if (id === CID) return state.apiMode === 'ok' ? send(200, 'application/json', apiJson) : send(500, 'application/json', '{}');
      return send(200, 'application/json', JSON.stringify({ ...JSON.parse(apiJson), uuid: id, name: titleOf(id) }));
    }
    if (p === `/api/organizations/${ORG}/chat_conversations/${CID}/completion`) {
      const c = state.completion;
      return c ? send(c.status ?? 200, c.contentType ?? 'text/event-stream', c.body ?? '', c.headers) : send(500, 'application/json', '{}');
    }
    if (p === `/api/organizations/${ORG}/usage`) return send(200, 'application/json', JSON.stringify(state.usage));
    if (p === '/api/organizations') return send(200, 'application/json', JSON.stringify([{ uuid: ORG, capabilities: ['chat'] }]));
    if (p.endsWith('/PerformAction')) return send(200, 'application/connect+proto', Buffer.alloc(0));
    if (p.endsWith('/StreamTimeline')) return send(200, 'application/connect+proto', state.timeline);
    if (p.startsWith('/api/')) return send(404, 'application/json', '{}');
    return send(200, 'text/html; charset=utf-8', domHtml, { 'set-cookie': `lastActiveOrg=${ORG}; Path=/` });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { state, port, close: () => new Promise((r) => server.close(r)) };
}
