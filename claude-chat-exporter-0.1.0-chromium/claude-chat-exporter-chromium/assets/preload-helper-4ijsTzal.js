import { t as __commonJSMin } from "./rolldown-runtime-C78Zp_UF.js";
// \0vite/modulepreload-polyfill.js
(function polyfill() {
	const relList = document.createElement("link").relList;
	if (relList && relList.supports && relList.supports("modulepreload")) return;
	for (const link of document.querySelectorAll("link[rel=\"modulepreload\"]")) processPreload(link);
	new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			if (mutation.type !== "childList") continue;
			for (const node of mutation.addedNodes) if (node.tagName === "LINK" && node.rel === "modulepreload") processPreload(node);
		}
	}).observe(document, {
		childList: true,
		subtree: true
	});
	function getFetchOpts(link) {
		const fetchOpts = {};
		if (link.integrity) fetchOpts.integrity = link.integrity;
		if (link.referrerPolicy) fetchOpts.referrerPolicy = link.referrerPolicy;
		if (link.crossOrigin === "use-credentials") fetchOpts.credentials = "include";
		else if (link.crossOrigin === "anonymous") fetchOpts.credentials = "omit";
		else fetchOpts.credentials = "same-origin";
		return fetchOpts;
	}
	function processPreload(link) {
		if (link.ep) return;
		link.ep = true;
		const fetchOpts = getFetchOpts(link);
		fetch(link.href, fetchOpts);
	}
})();
// ../shared/src/markdown-utils.ts
/** Rough, model-agnostic estimate (~4 chars per token). Good enough for sizing, not billing. */
function estimateTokens(text) {
	return Math.ceil(text.length / 4);
}
var FENCE_LINE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
/** Wrap code in a fence that is guaranteed to be longer than any backtick run inside it. */
function fence(code, lang = "") {
	let longest = 2;
	for (const r of code.match(/`+/g) ?? []) if (r.length > longest) longest = r.length;
	const f = "`".repeat(longest + 1);
	return `${f}${lang}\n${code}\n${f}`;
}
/** Shift ATX headings down (outside fenced code), capped at h6. */
function demoteHeadings(md, offset) {
	if (!offset) return md;
	let open = null;
	return md.split("\n").map((line) => {
		const f = FENCE_LINE.exec(line);
		if (f) {
			if (!open) open = {
				ch: f[1][0],
				len: f[1].length
			};
			else if (f[1][0] === open.ch && f[1].length >= open.len && f[2].trim() === "") open = null;
			return line;
		}
		if (open) return line;
		const h = /^( {0,3})(#{1,6})(\s.*)$/.exec(line);
		return h ? `${h[1]}${"#".repeat(Math.min(6, h[2].length + offset))}${h[3]}` : line;
	}).join("\n");
}
[.../* @__PURE__ */ new Set([
	"p",
	"div",
	"section",
	"article",
	"main",
	"header",
	"footer",
	"aside",
	"nav",
	"figure",
	"figcaption",
	"details",
	"summary",
	"dl",
	"dt",
	"dd",
	"form",
	"fieldset",
	"address",
	"li"
])];
// ../shared/src/filename.ts
var DEFAULT_FILENAME_TEMPLATE = "{date}_{title}_{model}";
var RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
function slugify(input, max = 60) {
	const slug = input.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
	return Array.from(slug).slice(0, max).join("").replace(/-+$/g, "");
}
/**
* Deterministic filenames: the same conversation always maps to the same name, so exports
* overwrite cleanly and diff well under version control.
* Tokens: {date} {time} {title} {model} {id} {messages}
*/
function renderFilename(template, c, extension, suffix = "") {
	const when = new Date(c.createdAt ?? c.exportedAt);
	const iso = Number.isNaN(when.getTime()) ? (/* @__PURE__ */ new Date(0)).toISOString() : when.toISOString();
	const vars = {
		date: iso.slice(0, 10),
		time: iso.slice(11, 16).replace(":", ""),
		title: slugify(c.title) || "untitled",
		model: slugify(c.model ?? ""),
		id: (c.id ?? "").slice(0, 8),
		messages: String(c.messages.length)
	};
	let base = template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
	base = base.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/^[\s._-]+|[\s._-]+$/g, "");
	base = base.replace(/([_-])\1+/g, "$1");
	base = Array.from(base).slice(0, 80).join("").replace(/[\s._-]+$/, "");
	if (!base) base = "claude-conversation";
	if (RESERVED.test(base)) base = `_${base}`;
	return `${base}${suffix ? `_${suffix}` : ""}.${extension}`;
}
// ../shared/src/exporters/markdown.ts
/** "2026-12-01 10:00 UTC": fixed format so exports stay deterministic across locales. */
function formatStamp(iso) {
	const t = iso ? new Date(iso) : void 0;
	return t && !Number.isNaN(t.getTime()) ? `${t.toISOString().slice(0, 10)} ${t.toISOString().slice(11, 16)} UTC` : void 0;
}
var yaml = (v) => typeof v === "number" ? String(v) : JSON.stringify(v);
function renderMarkdown(c, opts = {}) {
	const { frontmatter = true, headingOffset = 0, userLabel = "Human", assistantLabel = "Claude", includeExportedAt = true, includeTimestamps = true } = opts;
	const parts = [];
	if (frontmatter) {
		const body = [
			["title", c.title],
			["source", c.url || void 0],
			["conversation_id", c.id],
			["model", c.model],
			["created_at", c.createdAt],
			["updated_at", c.updatedAt],
			["exported_at", includeExportedAt ? c.exportedAt : void 0],
			["message_count", c.messages.length],
			["token_estimate", c.tokenEstimate],
			["parser", `${c.source.parserId}@${c.source.parserVersion}`]
		].filter((r) => r[1] !== void 0).map(([k, v]) => `${k}: ${yaml(v)}`).join("\n");
		parts.push(`---\n${body}\n---`);
	}
	parts.push(`# ${c.title.replace(/\s+/g, " ")}`);
	for (const m of c.messages) {
		const label = m.role === "user" ? userLabel : assistantLabel;
		const stamp = includeTimestamps ? formatStamp(m.createdAt) : void 0;
		parts.push(`## ${label}${stamp ? ` — ${stamp}` : ""}`);
		parts.push(demoteHeadings(m.markdown, headingOffset) || "*(empty message)*");
	}
	return parts.join("\n\n") + "\n";
}
// ../shared/src/exporters/context.ts
var HANDOFF_INSTRUCTIONS = [
	"You are taking over a conversation that started in a different AI chat. The full transcript follows below.",
	"",
	"1. Read all of it and absorb the context.",
	"2. Work out the current state: what has been built or decided, the constraints, and anything still open.",
	"3. Do not redo or re-explain steps that were already solved.",
	"4. Reply with a short summary of that state and what you understand should happen next, then continue from the last turn when I send my next message."
].join("\n");
/**
* One self-contained Markdown prompt for pasting into another AI (ChatGPT, Gemini, a second Claude
* account) so the thread can continue without losing context. Turns use `### User:` / `### Assistant:`.
*/
function renderContextPrompt(c, opts = {}) {
	const { handoff = true, maxTokens, userLabel = "User", assistantLabel = "Assistant" } = opts;
	const turns = c.messages.map((m) => ({
		tokens: m.tokenEstimate + 4,
		text: `### ${m.role === "user" ? userLabel : assistantLabel}:\n${m.markdown}`
	}));
	let kept = turns;
	if (maxTokens !== void 0) {
		let budget = maxTokens;
		let from = turns.length;
		while (from > 0 && (budget - turns[from - 1].tokens >= 0 || from === turns.length)) {
			budget -= turns[from - 1].tokens;
			from--;
		}
		kept = turns.slice(from);
	}
	const omitted = turns.length - kept.length;
	const date = c.exportedAt.slice(0, 10);
	const parts = [];
	if (handoff) parts.push(HANDOFF_INSTRUCTIONS, "---");
	parts.push(`# Conversation transcript: ${c.title.replace(/\s+/g, " ")}`);
	parts.push(`*Exported from Claude on ${date}, ${c.messages.length} messages.*`);
	if (omitted) parts.push(`*[${omitted} earlier message${omitted === 1 ? "" : "s"} omitted to fit the requested size.]*`);
	parts.push(...kept.map((t) => t.text));
	if (handoff) parts.push("---", "*[End of transcript. Continue from here.]*");
	return parts.join("\n\n") + "\n";
}
// ../shared/src/exporters/json.ts
/** Full-fidelity machine-readable export (the same `Conversation` object the other exporters use). */
function renderJson(c, opts = {}) {
	const { exportedAt, ...rest } = c;
	const body = opts.includeExportedAt === false ? rest : {
		...rest,
		exportedAt
	};
	return JSON.stringify(body, null, 2) + "\n";
}
// ../shared/src/exporters/topics.ts
var STOP = new Set("a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further get gets got had hadn't has hasn't have haven't having he her here hers herself him himself his how i if in into is isn't it it's its itself just let's like make me more most my myself no nor not now of off on once only or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that that's the their theirs them themselves then there these they this those through to too under until up us use used using very want was wasn't we were weren't what when where which while who whom why will with won't would wouldn't you your yours yourself yourselves yes please thanks thank sure okay ok well need needs one two new here's there's let know see way think file code claude human assistant".split(/\s+/));
var strip = (md) => md.replace(/(^|\n) {0,3}(`{3,}|~{3,})[\s\S]*?(\n {0,3}\2[`~]*(?=\n|$)|$)/g, " ").replace(/`[^`\n]*`/g, " ").replace(/https?:\/\/\S+/g, " ");
function termCounts(c) {
	const counts = /* @__PURE__ */ new Map();
	const add = (text, weight) => {
		for (const m of text.toLowerCase().matchAll(/[\p{L}][\p{L}\p{N}'-]*/gu)) {
			const w = m[0].replace(/^['-]+|['-]+$/g, "");
			if (w.length >= 3 && w.length <= 30 && !STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + weight);
		}
	};
	add(c.title, 4);
	for (const m of c.messages) add(strip(m.markdown), 1);
	return counts;
}
/** A tag Obsidian and Notion both accept: lowercase, no spaces. */
var toTag = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");
/**
* Deterministic keyword topics per conversation (no AI): term frequency, with title words weighted up, scaled by how
* rare the word is across the batch so that generic words do not become topics.
*/
function topicsFor(convs, perConv = 6) {
	const counts = convs.map(termCounts);
	const df = /* @__PURE__ */ new Map();
	for (const m of counts) for (const w of m.keys()) df.set(w, (df.get(w) ?? 0) + 1);
	const n = convs.length;
	return counts.map((m) => [...m.entries()].map(([w, tf]) => ({
		w,
		score: (1 + Math.log(tf)) * Math.log(1 + n / (df.get(w) ?? 1))
	})).sort((a, b) => b.score - a.score || a.w.localeCompare(b.w)).slice(0, perConv).map((x) => x.w));
}
// ../shared/src/exporters/obsidian.ts
var q = (v) => JSON.stringify(v);
var day = (iso) => iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toISOString().slice(0, 10) : void 0;
/** One Obsidian note: properties (frontmatter) Dataview and the Properties pane understand, tags, callout, and Related backlinks. */
function renderObsidianNote(c, opts = {}) {
	const { topics = [], related = [], headingOffset = 2 } = opts;
	const tags = ["claude", ...topics.map(toTag).filter(Boolean)];
	const fm = [
		"---",
		`title: ${q(c.title)}`,
		`aliases:\n  - ${q(c.title)}`
	];
	const created = day(c.createdAt ?? c.exportedAt);
	const updated = day(c.updatedAt ?? c.createdAt ?? c.exportedAt);
	if (created) fm.push(`created: ${created}`);
	if (updated) fm.push(`updated: ${updated}`);
	if (c.createdAt) fm.push(`created_at: ${q(c.createdAt)}`);
	if (c.url) fm.push(`source: ${q(c.url)}`);
	if (c.id) fm.push(`conversation_id: ${q(c.id)}`);
	if (c.model) fm.push(`model: ${q(c.model)}`);
	fm.push(`messages: ${c.messages.length}`, `tokens: ${c.tokenEstimate}`, `tags:\n${tags.map((t) => `  - ${t}`).join("\n")}`, "---");
	const body = [`# ${c.title.replace(/\s+/g, " ")}`];
	body.push(["> [!info] Claude conversation", `> ${c.messages.length} messages${c.model ? ` · ${c.model}` : ""}${c.url ? ` · [Open in Claude](${c.url})` : ""}`].join("\n"));
	for (const m of c.messages) {
		const stamp = formatStamp(m.createdAt);
		body.push(`## ${m.role === "user" ? "Human" : "Claude"}${stamp ? ` — ${stamp}` : ""}`, demoteHeadings(m.markdown, headingOffset) || "*(empty message)*");
	}
	if (related.length) body.push("## Related", related.map((r) => `- [[${r.name}|${r.title.replace(/[\]|]/g, " ")}]] (shared: ${r.shared.join(", ")})`).join("\n"));
	return `${fm.join("\n")}\n\n${body.join("\n\n")}\n`;
}
/** Map-of-content note listing every conversation, grouped by month, newest first. */
function renderObsidianIndex(entries, exportedAt) {
	const byMonth = /* @__PURE__ */ new Map();
	for (const e of entries) {
		const month = (day(e.conv.createdAt ?? e.conv.exportedAt) ?? "undated").slice(0, 7);
		byMonth.set(month, [...byMonth.get(month) ?? [], e]);
	}
	const lines = [
		"---",
		"title: \"Claude Index\"",
		"tags:\n  - claude\n  - index",
		`updated: ${exportedAt.slice(0, 10)}`,
		"---",
		"",
		"# Claude Index",
		"",
		`${entries.length} conversations, exported ${exportedAt.slice(0, 10)}.`
	];
	for (const month of [...byMonth.keys()].sort().reverse()) {
		lines.push("", `## ${month}`, "");
		for (const e of byMonth.get(month)) lines.push(`- [[${e.name}|${e.conv.title.replace(/[\]|]/g, " ")}]] · ${e.conv.messages.length} messages${e.topics.length ? ` · ${e.topics.slice(0, 4).map(toTag).join(", ")}` : ""}`);
	}
	return lines.join("\n") + "\n";
}
// ../shared/src/exporters/rag.ts
var FENCE$1 = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)/;
function toBlocks(md) {
	const lines = md.replace(/\r\n?/g, "\n").split("\n");
	const blocks = [];
	let para = [];
	const flush = () => {
		const t = para.join("\n").trim();
		if (t) blocks.push({
			text: t,
			code: false,
			lang: ""
		});
		para = [];
	};
	for (let i = 0; i < lines.length; i++) {
		const f = FENCE$1.exec(lines[i]);
		if (f) {
			flush();
			const buf = [lines[i]];
			for (i++; i < lines.length; i++) {
				buf.push(lines[i]);
				const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
				if (close && close[1][0] === f[1][0] && close[1].length >= f[1].length) break;
			}
			blocks.push({
				text: buf.join("\n"),
				code: true,
				lang: f[2]
			});
		} else if (!lines[i].trim()) flush();
		else para.push(lines[i]);
	}
	flush();
	return blocks;
}
function splitOversize(b, max) {
	if (estimateTokens(b.text) <= max) return [b];
	const out = [];
	if (b.code) {
		const inner = b.text.split("\n").slice(1, -1);
		let cur = [];
		const push = () => {
			if (cur.length) out.push({
				text: fence(cur.join("\n"), b.lang),
				code: true,
				lang: b.lang
			});
			cur = [];
		};
		for (const line of inner) {
			if (cur.length && estimateTokens(cur.join("\n") + "\n" + line) > max - 8) push();
			cur.push(line);
		}
		push();
		return out;
	}
	let cur = "";
	for (const piece of b.text.split(/(?<=[.!?])\s+|\n/)) for (let p = piece; p; p = p.slice(max * 4)) {
		const part = p.slice(0, max * 4);
		if (cur && estimateTokens(`${cur} ${part}`) > max) {
			out.push({
				text: cur,
				code: false,
				lang: ""
			});
			cur = "";
		}
		cur = cur ? `${cur} ${part}` : part;
	}
	if (cur) out.push({
		text: cur,
		code: false,
		lang: ""
	});
	return out;
}
/** Markdown to chunks: paragraphs are packed up to the target; fenced code is kept whole unless it must be split. */
function chunkMarkdown(md, opts = {}) {
	const { targetTokens = 350, maxTokens = 500, overlapTokens = 40 } = opts;
	const blocks = toBlocks(md).flatMap((b) => splitOversize(b, maxTokens));
	const chunks = [];
	const join = (bs) => bs.map((b) => b.text).join("\n\n");
	let cur = [];
	let carried = 0;
	const emit = () => void chunks.push({
		text: join(cur),
		hasCode: cur.some((b) => b.code)
	});
	for (const b of blocks) {
		if (cur.length > carried && estimateTokens(join([...cur, b])) > targetTokens) {
			emit();
			const tail = cur[cur.length - 1];
			cur = !tail.code && overlapTokens > 0 && estimateTokens(tail.text) <= overlapTokens ? [tail] : [];
			carried = cur.length;
		}
		if (cur.length && estimateTokens(join([...cur, b])) > maxTokens) {
			cur = [];
			carried = 0;
		}
		cur.push(b);
	}
	if (cur.length > carried) emit();
	return chunks;
}
function chunkConversation(c, opts = {}) {
	const { contextPrefix = true } = opts;
	const convId = c.id ?? (slugify(c.title) || "conversation");
	const out = [];
	for (const m of c.messages) {
		const parts = chunkMarkdown(m.markdown, opts);
		parts.forEach((p, i) => {
			const speaker = m.role === "user" ? "Human" : "Claude";
			out.push({
				id: `${convId}:${m.index}:${i}`,
				conversation_id: convId,
				title: c.title,
				role: m.role,
				message_index: m.index,
				chunk_index: i,
				chunk_count: parts.length,
				created_at: m.createdAt ?? c.createdAt,
				model: c.model,
				source: c.url || void 0,
				tokens: estimateTokens(p.text),
				has_code: p.hasCode,
				text: p.text,
				embed_text: contextPrefix ? `Conversation: ${c.title}\nSpeaker: ${speaker}\n\n${p.text}` : p.text
			});
		});
	}
	return out;
}
/** One JSON object per line, ready for any embedding pipeline. Deterministic. */
function renderRagJsonl(convs, opts = {}) {
	return convs.flatMap((c) => chunkConversation(c, opts)).map((x) => JSON.stringify(x)).join("\n") + "\n";
}
// ../shared/src/md/parse.ts
var FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
var HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
var HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
var LIST = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
var TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/;
var indentOf = (l) => l.length - l.trimStart().length;
var safeHref = (h) => /^(https?:|mailto:)/i.test(h.trim()) ? h.trim() : null;
function splitRow(line) {
	const cells = [];
	let cur = "";
	const t = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
	for (let i = 0; i < t.length; i++) if (t[i] === "\\" && t[i + 1] === "|") {
		cur += "|";
		i++;
	} else if (t[i] === "|") {
		cells.push(cur.trim());
		cur = "";
	} else cur += t[i];
	cells.push(cur.trim());
	return cells;
}
function parseMarkdown(md) {
	const lines = md.replace(/\r\n?/g, "\n").split("\n");
	const out = [];
	let i = 0;
	const startsBlock = (l, next) => FENCE.test(l) || HEADING.test(l) || HR.test(l) || /^ {0,3}>/.test(l) || LIST.test(l) || /^ {0,3}\$\$\s*$/.test(l) || l.includes("|") && next !== void 0 && TABLE_SEP.test(next) && next.includes("-");
	while (i < lines.length) {
		const line = lines[i];
		if (!line.trim()) {
			i++;
			continue;
		}
		const f = FENCE.exec(line);
		if (f) {
			const ch = f[1][0], len = f[1].length, buf = [];
			i++;
			while (i < lines.length) {
				const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
				if (close && close[1][0] === ch && close[1].length >= len) {
					i++;
					break;
				}
				buf.push(lines[i++]);
			}
			out.push({
				t: "code",
				lang: f[2],
				v: buf.join("\n")
			});
			continue;
		}
		if (/^ {0,3}\$\$\s*$/.test(line)) {
			const buf = [];
			i++;
			while (i < lines.length && !/^ {0,3}\$\$\s*$/.test(lines[i])) buf.push(lines[i++]);
			i++;
			out.push({
				t: "math",
				v: buf.join("\n")
			});
			continue;
		}
		const h = HEADING.exec(line);
		if (h) {
			out.push({
				t: "heading",
				level: h[1].length,
				c: parseInline(h[2])
			});
			i++;
			continue;
		}
		if (HR.test(line)) {
			out.push({ t: "hr" });
			i++;
			continue;
		}
		if (/^ {0,3}>/.test(line)) {
			const buf = [];
			while (i < lines.length && /^ {0,3}>/.test(lines[i])) buf.push(lines[i++].replace(/^ {0,3}> ?/, ""));
			out.push({
				t: "quote",
				c: parseMarkdown(buf.join("\n"))
			});
			continue;
		}
		const li = LIST.exec(line);
		if (li) {
			const ordered = /\d/.test(li[2]);
			const baseIndent = li[1].length;
			const items = [];
			const start = ordered ? parseInt(li[2], 10) : 1;
			while (i < lines.length) {
				const m = LIST.exec(lines[i]);
				if (!m || m[1].length !== baseIndent || /\d/.test(m[2]) !== ordered) break;
				const contentIndent = baseIndent + m[2].length + 1;
				const body = [m[3]];
				i++;
				while (i < lines.length) {
					const l = lines[i];
					if (!l.trim()) {
						const nxt = lines.slice(i + 1).find((x) => x.trim());
						if (nxt !== void 0 && indentOf(nxt) >= contentIndent) {
							body.push("");
							i++;
							continue;
						}
						break;
					}
					if (indentOf(l) >= contentIndent) {
						body.push(l.slice(contentIndent));
						i++;
						continue;
					}
					break;
				}
				items.push(parseMarkdown(body.join("\n")));
				while (i < lines.length && !lines[i].trim() && LIST.test(lines.slice(i + 1).find((x) => x.trim()) ?? "") && indentOf(lines.slice(i + 1).find((x) => x.trim())) === baseIndent) i++;
			}
			out.push({
				t: "list",
				ordered,
				start,
				items
			});
			continue;
		}
		if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
			const head = splitRow(line).map(parseInline);
			i += 2;
			const rows = [];
			while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(splitRow(lines[i++]).map(parseInline));
			out.push({
				t: "table",
				head,
				rows
			});
			continue;
		}
		const para = [line];
		i++;
		while (i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])) para.push(lines[i++]);
		out.push({
			t: "para",
			c: parseInline(para.join("\n"))
		});
	}
	return out;
}
function parseInline(s) {
	const out = [];
	let buf = "";
	let i = 0;
	const flush = () => {
		if (buf) {
			out.push({
				t: "text",
				v: buf
			});
			buf = "";
		}
	};
	const closeOf = (marker, from) => {
		for (let j = from; j <= s.length - marker.length; j++) {
			if (s[j] === "\\") {
				j++;
				continue;
			}
			if (s.startsWith(marker, j)) return j;
		}
		return -1;
	};
	while (i < s.length) {
		const ch = s[i];
		if (ch === "\\" && i + 1 < s.length) {
			if (s[i + 1] === "\n") {
				flush();
				out.push({ t: "br" });
				i += 2;
				continue;
			}
			if (/[\\`*_{}[\]()#+\-.!$<>|~]/.test(s[i + 1])) {
				buf += s[i + 1];
				i += 2;
				continue;
			}
		}
		if (ch === "\n") {
			if (/ {2,}$/.test(buf)) {
				buf = buf.replace(/ +$/, "");
				flush();
				out.push({ t: "br" });
			} else buf += " ";
			i++;
			continue;
		}
		if (ch === "`") {
			const run = /^`+/.exec(s.slice(i))[0];
			const end = s.indexOf(run, i + run.length);
			if (end > 0 && s[end + run.length] !== "`") {
				flush();
				out.push({
					t: "code",
					v: s.slice(i + run.length, end).replace(/\n/g, " ").replace(/^ (.*) $/, "$1")
				});
				i = end + run.length;
				continue;
			}
			buf += run;
			i += run.length;
			continue;
		}
		if (ch === "$") {
			if (s.startsWith("$$", i)) {
				const end = s.indexOf("$$", i + 2);
				if (end > i + 2) {
					flush();
					out.push({
						t: "math",
						v: s.slice(i + 2, end).trim(),
						display: true
					});
					i = end + 2;
					continue;
				}
			} else {
				const end = closeOf("$", i + 1);
				const body = end > 0 ? s.slice(i + 1, end) : "";
				if (end > i + 1 && !body.includes("\n") && !/^\s|\s$/.test(body) && !/^\d[\d,.]*$/.test(body)) {
					flush();
					out.push({
						t: "math",
						v: body,
						display: false
					});
					i = end + 1;
					continue;
				}
			}
		}
		let matched = false;
		for (const [marker, t] of [
			["**", "strong"],
			["__", "strong"],
			["~~", "del"]
		]) if (s.startsWith(marker, i) && !/\s/.test(s[i + 2] ?? " ") && (marker !== "__" || !/\w/.test(s[i - 1] ?? " "))) {
			const end = closeOf(marker, i + 2);
			if (end > i + 2) {
				flush();
				out.push({
					t,
					c: parseInline(s.slice(i + 2, end))
				});
				i = end + 2;
				matched = true;
				break;
			}
		}
		if (matched) continue;
		if ((ch === "*" || ch === "_") && !s.startsWith(ch + ch, i) && !/\s/.test(s[i + 1] ?? " ") && (ch === "*" || !/\w/.test(s[i - 1] ?? " "))) {
			let end = -1;
			for (let j = i + 1; j < s.length; j++) {
				if (s[j] === "\\") {
					j++;
					continue;
				}
				if (s[j] === ch && s[j + 1] !== ch && s[j - 1] !== ch && !/\s/.test(s[j - 1]) && (ch === "*" || !/\w/.test(s[j + 1] ?? " "))) {
					end = j;
					break;
				}
			}
			if (end > i + 1) {
				flush();
				out.push({
					t: "em",
					c: parseInline(s.slice(i + 1, end))
				});
				i = end + 1;
				continue;
			}
		}
		if (ch === "[") {
			let depth = 0, close = -1;
			for (let j = i; j < s.length; j++) {
				if (s[j] === "\\") {
					j++;
					continue;
				}
				if (s[j] === "[") depth++;
				else if (s[j] === "]" && --depth === 0) {
					close = j;
					break;
				}
			}
			if (close > 0 && s[close + 1] === "(") {
				let d = 0, end = -1;
				for (let j = close + 1; j < s.length; j++) if (s[j] === "(") d++;
				else if (s[j] === ")" && --d === 0) {
					end = j;
					break;
				}
				if (end > 0) {
					const href = safeHref(s.slice(close + 2, end).trim().split(/\s+/)[0]);
					const c = parseInline(s.slice(i + 1, close));
					flush();
					if (href) out.push({
						t: "link",
						href,
						c
					});
					else out.push(...c);
					i = end + 1;
					continue;
				}
			}
		}
		if (ch === "<") {
			const m = /^<((?:https?:\/\/|mailto:)[^>\s]+)>/.exec(s.slice(i));
			if (m) {
				flush();
				out.push({
					t: "link",
					href: m[1],
					c: [{
						t: "text",
						v: m[1]
					}]
				});
				i += m[0].length;
				continue;
			}
		}
		buf += ch;
		i++;
	}
	flush();
	return out;
}
function inlineText(c) {
	return c.map((n) => n.t === "text" || n.t === "code" ? n.v : n.t === "math" ? n.display ? `$$${n.v}$$` : `$${n.v}$` : n.t === "br" ? "\n" : inlineText(n.c)).join("");
}
// ../shared/src/exporters/text.ts
function plain(blocks, indent = "") {
	const out = [];
	for (const b of blocks) switch (b.t) {
		case "heading":
			out.push(indent + inlineText(b.c).toUpperCase());
			break;
		case "para":
			out.push(inlineText(b.c).split("\n").map((l) => indent + l).join("\n"));
			break;
		case "code":
			out.push(b.v.split("\n").map((l) => `${indent}    ${l}`).join("\n"));
			break;
		case "math":
			out.push(`${indent}${b.v}`);
			break;
		case "quote":
			out.push(plain(b.c, indent + "> ").join("\n"));
			break;
		case "hr":
			out.push(indent + "----");
			break;
		case "list":
			out.push(b.items.map((item, n) => {
				const marker = b.ordered ? `${b.start + n}. ` : "- ";
				const [first = "", ...rest] = plain(item, "").join("\n").split("\n");
				return [indent + marker + first, ...rest.map((l) => indent + " ".repeat(marker.length) + l)].join("\n");
			}).join("\n"));
			break;
		case "table": out.push([b.head, ...b.rows].map((r) => indent + r.map(inlineText).join(" | ")).join("\n"));
	}
	return out;
}
/** Plain text: no Markdown syntax, code indented, turns separated by a rule. */
function renderText(c) {
	const parts = [
		c.title,
		"=".repeat(Math.min(Math.max(c.title.length, 3), 72)),
		""
	];
	c.messages.forEach((m, i) => {
		const stamp = formatStamp(m.createdAt);
		parts.push(`${m.role === "user" ? "HUMAN" : "CLAUDE"}${stamp ? ` (${stamp})` : ""}`, "", plain(parseMarkdown(m.markdown)).join("\n\n"));
		if (i < c.messages.length - 1) parts.push("", "-".repeat(40), "");
	});
	return parts.join("\n") + "\n";
}
// ../shared/src/exporters/csv.ts
/** A cell that starts with = + - @ is read as a formula by spreadsheet apps; neutralise it. */
function cell(v) {
	let s = v === void 0 ? "" : String(v);
	if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
	return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, "\"\"")}"` : s;
}
/** One row per message, RFC 4180 quoting, UTF-8 BOM so Excel reads non-ASCII correctly. */
function renderCsv(c) {
	const rows = [[
		"index",
		"role",
		"timestamp",
		"token_estimate",
		"characters",
		"content"
	]];
	for (const m of c.messages) rows.push([
		m.index + 1,
		m.role,
		m.createdAt,
		m.tokenEstimate,
		m.markdown.length,
		m.markdown
	]);
	return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
// ../shared/src/exporters/html.ts
var esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var inline = (c) => c.map((n) => {
	switch (n.t) {
		case "text": return esc(n.v);
		case "code": return `<code>${esc(n.v)}</code>`;
		case "math": return `<span class="math${n.display ? " display" : ""}">${esc(n.v)}</span>`;
		case "strong": return `<strong>${inline(n.c)}</strong>`;
		case "em": return `<em>${inline(n.c)}</em>`;
		case "del": return `<del>${inline(n.c)}</del>`;
		case "link": return `<a href="${esc(n.href)}" rel="noopener noreferrer">${inline(n.c)}</a>`;
		case "br": return "<br>";
	}
}).join("");
function blocks(bs) {
	return bs.map((b) => {
		switch (b.t) {
			case "heading": {
				const l = Math.min(b.level + 2, 6);
				return `<h${l}>${inline(b.c)}</h${l}>`;
			}
			case "para": return `<p>${inline(b.c)}</p>`;
			case "code": return `<pre><code${b.lang ? ` class="language-${esc(b.lang)}"` : ""}>${esc(b.v)}</code></pre>`;
			case "math": return `<div class="math display">${esc(b.v)}</div>`;
			case "quote": return `<blockquote>${blocks(b.c)}</blockquote>`;
			case "hr": return "<hr>";
			case "list": {
				const tag = b.ordered ? "ol" : "ul";
				return `<${tag}${b.ordered && b.start !== 1 ? ` start="${b.start}"` : ""}>${b.items.map((i) => `<li>${blocks(i)}</li>`).join("")}</${tag}>`;
			}
			case "table": return `<div class="scroll"><table><thead><tr>${b.head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
		}
	}).join("\n");
}
var CSS = `:root{color-scheme:light dark;--bg:#fff;--ink:#14181f;--muted:#556070;--line:#d5dae1;--user:#eef4fa;--code:#f3f5f8}
@media(prefers-color-scheme:dark){:root{--bg:#12151a;--ink:#e8ecf1;--muted:#9aa6b6;--line:#323a46;--user:#1b2530;--code:#1b2028}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:820px;margin:0 auto;padding:32px 20px 64px}h1{font-size:1.7rem;margin:0 0 4px}.meta{color:var(--muted);margin:0 0 28px;font-size:.9rem}
.turn{border:1px solid var(--line);border-radius:10px;padding:14px 18px;margin:0 0 16px;overflow-wrap:anywhere}.turn.user{background:var(--user)}
.who{font-size:.8rem;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
pre{background:var(--code);border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;font-size:.88rem}code{font-family:ui-monospace,Menlo,Consolas,monospace}
p code,li code,td code{background:var(--code);padding:1px 5px;border-radius:4px}blockquote{margin:0 0 1em;padding-left:14px;border-left:3px solid var(--line);color:var(--muted)}
.scroll{overflow-x:auto}table{border-collapse:collapse;margin:0 0 1em}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left}
.math{font-family:ui-monospace,Menlo,Consolas,monospace}.math.display{display:block;margin:0 0 1em;white-space:pre-wrap}a{color:#1f5f8b}
@media(prefers-color-scheme:dark){a{color:#8cc0e8}}@media print{body{background:#fff;color:#000}.turn{break-inside:avoid-page;border-color:#bbb;background:#fff}pre{white-space:pre-wrap}main{padding:0}}`;
/**
* One self-contained HTML file: no scripts, no external requests (the CSP meta forbids them),
* light/dark aware and print-ready (also what the PDF export prints).
*/
function renderHtml(c) {
	const turns = c.messages.map((m) => {
		const stamp = formatStamp(m.createdAt);
		return `<section class="turn ${m.role}"><p class="who">${m.role === "user" ? "Human" : "Claude"}${stamp ? ` · ${esc(stamp)}` : ""}</p>\n${blocks(parseMarkdown(m.markdown))}</section>`;
	});
	const meta = [
		c.model,
		`${c.messages.length} messages`,
		c.createdAt ? `started ${c.createdAt.slice(0, 10)}` : void 0,
		`exported ${c.exportedAt.slice(0, 10)}`
	].filter(Boolean).join(" · ");
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${esc(c.title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<h1>${esc(c.title)}</h1>
<p class="meta">${esc(meta)}</p>
${turns.join("\n")}
</main>
</body>
</html>
`;
}
// ../shared/src/exporters/registry.ts
/** Single source of truth for the format chips in the UI. Add new exporters here. */
var EXPORTERS = [
	{
		id: "md",
		label: "Markdown",
		extension: "md",
		mime: "text/markdown;charset=utf-8",
		feature: "export.markdown",
		implemented: true,
		render: (c) => renderMarkdown(c)
	},
	{
		id: "context",
		label: "Context",
		extension: "md",
		mime: "text/markdown;charset=utf-8",
		feature: "export.context",
		implemented: true,
		suffix: "context",
		render: (c, o) => renderContextPrompt(c, { handoff: o?.handoff })
	},
	{
		id: "obsidian",
		label: "Obsidian",
		extension: "md",
		mime: "text/markdown;charset=utf-8",
		feature: "integrations.obsidian",
		implemented: true,
		suffix: "obsidian",
		render: (c) => renderObsidianNote(c, { topics: topicsFor([c], 6)[0] })
	},
	{
		id: "rag",
		label: "RAG",
		extension: "jsonl",
		mime: "application/x-ndjson",
		feature: "integrations.rag",
		implemented: true,
		suffix: "rag",
		render: (c) => renderRagJsonl([c])
	},
	{
		id: "json",
		label: "JSON",
		extension: "json",
		mime: "application/json",
		feature: "export.json",
		implemented: true,
		render: (c) => renderJson(c)
	},
	{
		id: "html",
		label: "HTML",
		extension: "html",
		mime: "text/html;charset=utf-8",
		feature: "export.html",
		implemented: true,
		render: (c) => renderHtml(c)
	},
	{
		id: "pdf",
		label: "PDF",
		extension: "pdf",
		mime: "application/pdf",
		feature: "export.pdf",
		implemented: true,
		target: "print",
		render: (c) => renderHtml(c)
	},
	{
		id: "docx",
		label: "DOCX",
		extension: "docx",
		mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		feature: "export.docx",
		implemented: true
	},
	{
		id: "txt",
		label: "TXT",
		extension: "txt",
		mime: "text/plain;charset=utf-8",
		feature: "export.txt",
		implemented: true,
		render: (c) => renderText(c)
	},
	{
		id: "csv",
		label: "CSV",
		extension: "csv",
		mime: "text/csv;charset=utf-8",
		feature: "export.csv",
		implemented: true,
		render: (c) => renderCsv(c)
	}
];
[
	"[data-testid=\"user-message\"]",
	".font-claude-response",
	".font-claude-message",
	"[data-is-streaming]",
	"[class*=\"font-claude\"]",
	"[class*=\"font-user\"]",
	"pre",
	"code",
	"textarea",
	"[contenteditable=\"true\"]",
	"[role=\"textbox\"]"
].join(",");
// ../shared/src/contract/selftest.ts
function summarizeChecks(checks) {
	const out = {
		pass: 0,
		warn: 0,
		fail: 0,
		skip: 0
	};
	for (const c of checks) out[c.status]++;
	return out;
}
// ../node_modules/.pnpm/webextension-polyfill@0.12.0/node_modules/webextension-polyfill/dist/browser-polyfill.js
var require_browser_polyfill = /* @__PURE__ */ __commonJSMin(((exports, module, this$1) => {
	var define;
	(function(global, factory) {
		if (typeof define === "function" && define.amd) define("webextension-polyfill", ["module"], factory);
		else if (typeof exports !== "undefined") factory(module);
		else {
			var mod = { exports: {} };
			factory(mod);
			global.browser = mod.exports;
		}
	})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this$1, function(module) {
		"use strict";
		if (!(globalThis.chrome && globalThis.chrome.runtime && globalThis.chrome.runtime.id)) throw new Error("This script should only be loaded in a browser extension.");
		if (!(globalThis.browser && globalThis.browser.runtime && globalThis.browser.runtime.id)) {
			const CHROME_SEND_MESSAGE_CALLBACK_NO_RESPONSE_MESSAGE = "The message port closed before a response was received.";
			const wrapAPIs = (extensionAPIs) => {
				const apiMetadata = {
					"alarms": {
						"clear": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"clearAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"get": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"getAll": {
							"minArgs": 0,
							"maxArgs": 0
						}
					},
					"bookmarks": {
						"create": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"get": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getChildren": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getRecent": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getSubTree": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getTree": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"move": {
							"minArgs": 2,
							"maxArgs": 2
						},
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeTree": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"search": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"update": {
							"minArgs": 2,
							"maxArgs": 2
						}
					},
					"browserAction": {
						"disable": {
							"minArgs": 0,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"enable": {
							"minArgs": 0,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"getBadgeBackgroundColor": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getBadgeText": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getPopup": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getTitle": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"openPopup": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"setBadgeBackgroundColor": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"setBadgeText": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"setIcon": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"setPopup": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"setTitle": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						}
					},
					"browsingData": {
						"remove": {
							"minArgs": 2,
							"maxArgs": 2
						},
						"removeCache": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeCookies": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeDownloads": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeFormData": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeHistory": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeLocalStorage": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removePasswords": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removePluginData": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"settings": {
							"minArgs": 0,
							"maxArgs": 0
						}
					},
					"commands": { "getAll": {
						"minArgs": 0,
						"maxArgs": 0
					} },
					"contextMenus": {
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"update": {
							"minArgs": 2,
							"maxArgs": 2
						}
					},
					"cookies": {
						"get": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getAll": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getAllCookieStores": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"set": {
							"minArgs": 1,
							"maxArgs": 1
						}
					},
					"devtools": {
						"inspectedWindow": { "eval": {
							"minArgs": 1,
							"maxArgs": 2,
							"singleCallbackArg": false
						} },
						"panels": {
							"create": {
								"minArgs": 3,
								"maxArgs": 3,
								"singleCallbackArg": true
							},
							"elements": { "createSidebarPane": {
								"minArgs": 1,
								"maxArgs": 1
							} }
						}
					},
					"downloads": {
						"cancel": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"download": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"erase": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getFileIcon": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"open": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"pause": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeFile": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"resume": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"search": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"show": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						}
					},
					"extension": {
						"isAllowedFileSchemeAccess": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"isAllowedIncognitoAccess": {
							"minArgs": 0,
							"maxArgs": 0
						}
					},
					"history": {
						"addUrl": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"deleteAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"deleteRange": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"deleteUrl": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getVisits": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"search": {
							"minArgs": 1,
							"maxArgs": 1
						}
					},
					"i18n": {
						"detectLanguage": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getAcceptLanguages": {
							"minArgs": 0,
							"maxArgs": 0
						}
					},
					"identity": { "launchWebAuthFlow": {
						"minArgs": 1,
						"maxArgs": 1
					} },
					"idle": { "queryState": {
						"minArgs": 1,
						"maxArgs": 1
					} },
					"management": {
						"get": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"getSelf": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"setEnabled": {
							"minArgs": 2,
							"maxArgs": 2
						},
						"uninstallSelf": {
							"minArgs": 0,
							"maxArgs": 1
						}
					},
					"notifications": {
						"clear": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"create": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"getAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"getPermissionLevel": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"update": {
							"minArgs": 2,
							"maxArgs": 2
						}
					},
					"pageAction": {
						"getPopup": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getTitle": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"hide": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"setIcon": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"setPopup": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"setTitle": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						},
						"show": {
							"minArgs": 1,
							"maxArgs": 1,
							"fallbackToNoCallback": true
						}
					},
					"permissions": {
						"contains": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getAll": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"request": {
							"minArgs": 1,
							"maxArgs": 1
						}
					},
					"runtime": {
						"getBackgroundPage": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"getPlatformInfo": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"openOptionsPage": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"requestUpdateCheck": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"sendMessage": {
							"minArgs": 1,
							"maxArgs": 3
						},
						"sendNativeMessage": {
							"minArgs": 2,
							"maxArgs": 2
						},
						"setUninstallURL": {
							"minArgs": 1,
							"maxArgs": 1
						}
					},
					"sessions": {
						"getDevices": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"getRecentlyClosed": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"restore": {
							"minArgs": 0,
							"maxArgs": 1
						}
					},
					"storage": {
						"local": {
							"clear": {
								"minArgs": 0,
								"maxArgs": 0
							},
							"get": {
								"minArgs": 0,
								"maxArgs": 1
							},
							"getBytesInUse": {
								"minArgs": 0,
								"maxArgs": 1
							},
							"remove": {
								"minArgs": 1,
								"maxArgs": 1
							},
							"set": {
								"minArgs": 1,
								"maxArgs": 1
							}
						},
						"managed": {
							"get": {
								"minArgs": 0,
								"maxArgs": 1
							},
							"getBytesInUse": {
								"minArgs": 0,
								"maxArgs": 1
							}
						},
						"sync": {
							"clear": {
								"minArgs": 0,
								"maxArgs": 0
							},
							"get": {
								"minArgs": 0,
								"maxArgs": 1
							},
							"getBytesInUse": {
								"minArgs": 0,
								"maxArgs": 1
							},
							"remove": {
								"minArgs": 1,
								"maxArgs": 1
							},
							"set": {
								"minArgs": 1,
								"maxArgs": 1
							}
						}
					},
					"tabs": {
						"captureVisibleTab": {
							"minArgs": 0,
							"maxArgs": 2
						},
						"create": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"detectLanguage": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"discard": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"duplicate": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"executeScript": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"get": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getCurrent": {
							"minArgs": 0,
							"maxArgs": 0
						},
						"getZoom": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"getZoomSettings": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"goBack": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"goForward": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"highlight": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"insertCSS": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"move": {
							"minArgs": 2,
							"maxArgs": 2
						},
						"query": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"reload": {
							"minArgs": 0,
							"maxArgs": 2
						},
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"removeCSS": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"sendMessage": {
							"minArgs": 2,
							"maxArgs": 3
						},
						"setZoom": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"setZoomSettings": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"update": {
							"minArgs": 1,
							"maxArgs": 2
						}
					},
					"topSites": { "get": {
						"minArgs": 0,
						"maxArgs": 0
					} },
					"webNavigation": {
						"getAllFrames": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"getFrame": {
							"minArgs": 1,
							"maxArgs": 1
						}
					},
					"webRequest": { "handlerBehaviorChanged": {
						"minArgs": 0,
						"maxArgs": 0
					} },
					"windows": {
						"create": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"get": {
							"minArgs": 1,
							"maxArgs": 2
						},
						"getAll": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"getCurrent": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"getLastFocused": {
							"minArgs": 0,
							"maxArgs": 1
						},
						"remove": {
							"minArgs": 1,
							"maxArgs": 1
						},
						"update": {
							"minArgs": 2,
							"maxArgs": 2
						}
					}
				};
				if (Object.keys(apiMetadata).length === 0) throw new Error("api-metadata.json has not been included in browser-polyfill");
				/**
				* A WeakMap subclass which creates and stores a value for any key which does
				* not exist when accessed, but behaves exactly as an ordinary WeakMap
				* otherwise.
				*
				* @param {function} createItem
				*        A function which will be called in order to create the value for any
				*        key which does not exist, the first time it is accessed. The
				*        function receives, as its only argument, the key being created.
				*/
				class DefaultWeakMap extends WeakMap {
					constructor(createItem, items = void 0) {
						super(items);
						this.createItem = createItem;
					}
					get(key) {
						if (!this.has(key)) this.set(key, this.createItem(key));
						return super.get(key);
					}
				}
				/**
				* Returns true if the given object is an object with a `then` method, and can
				* therefore be assumed to behave as a Promise.
				*
				* @param {*} value The value to test.
				* @returns {boolean} True if the value is thenable.
				*/
				const isThenable = (value) => {
					return value && typeof value === "object" && typeof value.then === "function";
				};
				/**
				* Creates and returns a function which, when called, will resolve or reject
				* the given promise based on how it is called:
				*
				* - If, when called, `chrome.runtime.lastError` contains a non-null object,
				*   the promise is rejected with that value.
				* - If the function is called with exactly one argument, the promise is
				*   resolved to that value.
				* - Otherwise, the promise is resolved to an array containing all of the
				*   function's arguments.
				*
				* @param {object} promise
				*        An object containing the resolution and rejection functions of a
				*        promise.
				* @param {function} promise.resolve
				*        The promise's resolution function.
				* @param {function} promise.reject
				*        The promise's rejection function.
				* @param {object} metadata
				*        Metadata about the wrapped method which has created the callback.
				* @param {boolean} metadata.singleCallbackArg
				*        Whether or not the promise is resolved with only the first
				*        argument of the callback, alternatively an array of all the
				*        callback arguments is resolved. By default, if the callback
				*        function is invoked with only a single argument, that will be
				*        resolved to the promise, while all arguments will be resolved as
				*        an array if multiple are given.
				*
				* @returns {function}
				*        The generated callback function.
				*/
				const makeCallback = (promise, metadata) => {
					return (...callbackArgs) => {
						if (extensionAPIs.runtime.lastError) promise.reject(new Error(extensionAPIs.runtime.lastError.message));
						else if (metadata.singleCallbackArg || callbackArgs.length <= 1 && metadata.singleCallbackArg !== false) promise.resolve(callbackArgs[0]);
						else promise.resolve(callbackArgs);
					};
				};
				const pluralizeArguments = (numArgs) => numArgs == 1 ? "argument" : "arguments";
				/**
				* Creates a wrapper function for a method with the given name and metadata.
				*
				* @param {string} name
				*        The name of the method which is being wrapped.
				* @param {object} metadata
				*        Metadata about the method being wrapped.
				* @param {integer} metadata.minArgs
				*        The minimum number of arguments which must be passed to the
				*        function. If called with fewer than this number of arguments, the
				*        wrapper will raise an exception.
				* @param {integer} metadata.maxArgs
				*        The maximum number of arguments which may be passed to the
				*        function. If called with more than this number of arguments, the
				*        wrapper will raise an exception.
				* @param {boolean} metadata.singleCallbackArg
				*        Whether or not the promise is resolved with only the first
				*        argument of the callback, alternatively an array of all the
				*        callback arguments is resolved. By default, if the callback
				*        function is invoked with only a single argument, that will be
				*        resolved to the promise, while all arguments will be resolved as
				*        an array if multiple are given.
				*
				* @returns {function(object, ...*)}
				*       The generated wrapper function.
				*/
				const wrapAsyncFunction = (name, metadata) => {
					return function asyncFunctionWrapper(target, ...args) {
						if (args.length < metadata.minArgs) throw new Error(`Expected at least ${metadata.minArgs} ${pluralizeArguments(metadata.minArgs)} for ${name}(), got ${args.length}`);
						if (args.length > metadata.maxArgs) throw new Error(`Expected at most ${metadata.maxArgs} ${pluralizeArguments(metadata.maxArgs)} for ${name}(), got ${args.length}`);
						return new Promise((resolve, reject) => {
							if (metadata.fallbackToNoCallback) try {
								target[name](...args, makeCallback({
									resolve,
									reject
								}, metadata));
							} catch (cbError) {
								console.warn(`${name} API method doesn't seem to support the callback parameter, falling back to call it without a callback: `, cbError);
								target[name](...args);
								metadata.fallbackToNoCallback = false;
								metadata.noCallback = true;
								resolve();
							}
							else if (metadata.noCallback) {
								target[name](...args);
								resolve();
							} else target[name](...args, makeCallback({
								resolve,
								reject
							}, metadata));
						});
					};
				};
				/**
				* Wraps an existing method of the target object, so that calls to it are
				* intercepted by the given wrapper function. The wrapper function receives,
				* as its first argument, the original `target` object, followed by each of
				* the arguments passed to the original method.
				*
				* @param {object} target
				*        The original target object that the wrapped method belongs to.
				* @param {function} method
				*        The method being wrapped. This is used as the target of the Proxy
				*        object which is created to wrap the method.
				* @param {function} wrapper
				*        The wrapper function which is called in place of a direct invocation
				*        of the wrapped method.
				*
				* @returns {Proxy<function>}
				*        A Proxy object for the given method, which invokes the given wrapper
				*        method in its place.
				*/
				const wrapMethod = (target, method, wrapper) => {
					return new Proxy(method, { apply(targetMethod, thisObj, args) {
						return wrapper.call(thisObj, target, ...args);
					} });
				};
				let hasOwnProperty = Function.call.bind(Object.prototype.hasOwnProperty);
				/**
				* Wraps an object in a Proxy which intercepts and wraps certain methods
				* based on the given `wrappers` and `metadata` objects.
				*
				* @param {object} target
				*        The target object to wrap.
				*
				* @param {object} [wrappers = {}]
				*        An object tree containing wrapper functions for special cases. Any
				*        function present in this object tree is called in place of the
				*        method in the same location in the `target` object tree. These
				*        wrapper methods are invoked as described in {@see wrapMethod}.
				*
				* @param {object} [metadata = {}]
				*        An object tree containing metadata used to automatically generate
				*        Promise-based wrapper functions for asynchronous. Any function in
				*        the `target` object tree which has a corresponding metadata object
				*        in the same location in the `metadata` tree is replaced with an
				*        automatically-generated wrapper function, as described in
				*        {@see wrapAsyncFunction}
				*
				* @returns {Proxy<object>}
				*/
				const wrapObject = (target, wrappers = {}, metadata = {}) => {
					let cache = Object.create(null);
					let handlers = {
						has(proxyTarget, prop) {
							return prop in target || prop in cache;
						},
						get(proxyTarget, prop, receiver) {
							if (prop in cache) return cache[prop];
							if (!(prop in target)) return;
							let value = target[prop];
							if (typeof value === "function") {
								if (typeof wrappers[prop] === "function") value = wrapMethod(target, target[prop], wrappers[prop]);
								else if (hasOwnProperty(metadata, prop)) {
									let wrapper = wrapAsyncFunction(prop, metadata[prop]);
									value = wrapMethod(target, target[prop], wrapper);
								} else value = value.bind(target);
							} else if (typeof value === "object" && value !== null && (hasOwnProperty(wrappers, prop) || hasOwnProperty(metadata, prop))) value = wrapObject(value, wrappers[prop], metadata[prop]);
							else if (hasOwnProperty(metadata, "*")) value = wrapObject(value, wrappers[prop], metadata["*"]);
							else {
								Object.defineProperty(cache, prop, {
									configurable: true,
									enumerable: true,
									get() {
										return target[prop];
									},
									set(value) {
										target[prop] = value;
									}
								});
								return value;
							}
							cache[prop] = value;
							return value;
						},
						set(proxyTarget, prop, value, receiver) {
							if (prop in cache) cache[prop] = value;
							else target[prop] = value;
							return true;
						},
						defineProperty(proxyTarget, prop, desc) {
							return Reflect.defineProperty(cache, prop, desc);
						},
						deleteProperty(proxyTarget, prop) {
							return Reflect.deleteProperty(cache, prop);
						}
					};
					let proxyTarget = Object.create(target);
					return new Proxy(proxyTarget, handlers);
				};
				/**
				* Creates a set of wrapper functions for an event object, which handles
				* wrapping of listener functions that those messages are passed.
				*
				* A single wrapper is created for each listener function, and stored in a
				* map. Subsequent calls to `addListener`, `hasListener`, or `removeListener`
				* retrieve the original wrapper, so that  attempts to remove a
				* previously-added listener work as expected.
				*
				* @param {DefaultWeakMap<function, function>} wrapperMap
				*        A DefaultWeakMap object which will create the appropriate wrapper
				*        for a given listener function when one does not exist, and retrieve
				*        an existing one when it does.
				*
				* @returns {object}
				*/
				const wrapEvent = (wrapperMap) => ({
					addListener(target, listener, ...args) {
						target.addListener(wrapperMap.get(listener), ...args);
					},
					hasListener(target, listener) {
						return target.hasListener(wrapperMap.get(listener));
					},
					removeListener(target, listener) {
						target.removeListener(wrapperMap.get(listener));
					}
				});
				const onRequestFinishedWrappers = new DefaultWeakMap((listener) => {
					if (typeof listener !== "function") return listener;
					/**
					* Wraps an onRequestFinished listener function so that it will return a
					* `getContent()` property which returns a `Promise` rather than using a
					* callback API.
					*
					* @param {object} req
					*        The HAR entry object representing the network request.
					*/
					return function onRequestFinished(req) {
						listener(wrapObject(req, {}, { getContent: {
							minArgs: 0,
							maxArgs: 0
						} }));
					};
				});
				const onMessageWrappers = new DefaultWeakMap((listener) => {
					if (typeof listener !== "function") return listener;
					/**
					* Wraps a message listener function so that it may send responses based on
					* its return value, rather than by returning a sentinel value and calling a
					* callback. If the listener function returns a Promise, the response is
					* sent when the promise either resolves or rejects.
					*
					* @param {*} message
					*        The message sent by the other end of the channel.
					* @param {object} sender
					*        Details about the sender of the message.
					* @param {function(*)} sendResponse
					*        A callback which, when called with an arbitrary argument, sends
					*        that value as a response.
					* @returns {boolean}
					*        True if the wrapped listener returned a Promise, which will later
					*        yield a response. False otherwise.
					*/
					return function onMessage(message, sender, sendResponse) {
						let didCallSendResponse = false;
						let wrappedSendResponse;
						let sendResponsePromise = new Promise((resolve) => {
							wrappedSendResponse = function(response) {
								didCallSendResponse = true;
								resolve(response);
							};
						});
						let result;
						try {
							result = listener(message, sender, wrappedSendResponse);
						} catch (err) {
							result = Promise.reject(err);
						}
						const isResultThenable = result !== true && isThenable(result);
						if (result !== true && !isResultThenable && !didCallSendResponse) return false;
						const sendPromisedResult = (promise) => {
							promise.then((msg) => {
								sendResponse(msg);
							}, (error) => {
								let message;
								if (error && (error instanceof Error || typeof error.message === "string")) message = error.message;
								else message = "An unexpected error occurred";
								sendResponse({
									__mozWebExtensionPolyfillReject__: true,
									message
								});
							}).catch((err) => {
								console.error("Failed to send onMessage rejected reply", err);
							});
						};
						if (isResultThenable) sendPromisedResult(result);
						else sendPromisedResult(sendResponsePromise);
						return true;
					};
				});
				const wrappedSendMessageCallback = ({ reject, resolve }, reply) => {
					if (extensionAPIs.runtime.lastError) {
						if (extensionAPIs.runtime.lastError.message === CHROME_SEND_MESSAGE_CALLBACK_NO_RESPONSE_MESSAGE) resolve();
						else reject(new Error(extensionAPIs.runtime.lastError.message));
					} else if (reply && reply.__mozWebExtensionPolyfillReject__) reject(new Error(reply.message));
					else resolve(reply);
				};
				const wrappedSendMessage = (name, metadata, apiNamespaceObj, ...args) => {
					if (args.length < metadata.minArgs) throw new Error(`Expected at least ${metadata.minArgs} ${pluralizeArguments(metadata.minArgs)} for ${name}(), got ${args.length}`);
					if (args.length > metadata.maxArgs) throw new Error(`Expected at most ${metadata.maxArgs} ${pluralizeArguments(metadata.maxArgs)} for ${name}(), got ${args.length}`);
					return new Promise((resolve, reject) => {
						const wrappedCb = wrappedSendMessageCallback.bind(null, {
							resolve,
							reject
						});
						args.push(wrappedCb);
						apiNamespaceObj.sendMessage(...args);
					});
				};
				const staticWrappers = {
					devtools: { network: { onRequestFinished: wrapEvent(onRequestFinishedWrappers) } },
					runtime: {
						onMessage: wrapEvent(onMessageWrappers),
						onMessageExternal: wrapEvent(onMessageWrappers),
						sendMessage: wrappedSendMessage.bind(null, "sendMessage", {
							minArgs: 1,
							maxArgs: 3
						})
					},
					tabs: { sendMessage: wrappedSendMessage.bind(null, "sendMessage", {
						minArgs: 2,
						maxArgs: 3
					}) }
				};
				const settingMetadata = {
					clear: {
						minArgs: 1,
						maxArgs: 1
					},
					get: {
						minArgs: 1,
						maxArgs: 1
					},
					set: {
						minArgs: 1,
						maxArgs: 1
					}
				};
				apiMetadata.privacy = {
					network: { "*": settingMetadata },
					services: { "*": settingMetadata },
					websites: { "*": settingMetadata }
				};
				return wrapObject(extensionAPIs, staticWrappers, apiMetadata);
			};
			module.exports = wrapAPIs(chrome);
		} else module.exports = globalThis.browser;
	});
}));
// \0vite/preload-helper.js
var scriptRel = "modulepreload";
var assetsURL = function(dep, importerUrl) {
	return new URL(dep, importerUrl).href;
};
var seen = {};
var failedCssLinks = {};
var isCssPreloadUrl = function isCssPreloadUrl(url) {
	return url.pathname.endsWith(".css");
};
var preloadOnce = function preloadOnce(seen, href, preload) {
	if (href in seen) return seen[href];
	const promise = preload();
	if (!promise) {
		seen[href] = void 0;
		return;
	}
	const preloadPromise = promise.then(() => {
		seen[href] = void 0;
	}, (err) => {
		delete seen[href];
		throw err;
	});
	seen[href] = preloadPromise;
	return preloadPromise;
};
var __vitePreload = function preload(baseModule, deps, importerUrl) {
	let promise = Promise.resolve();
	if (deps && deps.length > 0) {
		let preloadedHrefs;
		const cspNonceMeta = document.querySelector("meta[property=csp-nonce]");
		const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
		function allSettled(promises) {
			return Promise.all(promises.map((p) => Promise.resolve(p).then((value) => ({
				status: "fulfilled",
				value
			}), (reason) => ({
				status: "rejected",
				reason
			}))));
		}
		function importMetaResolve(specifier) {
			if (import.meta.resolve) return new URL(import.meta.resolve(specifier));
			return new URL(
				specifier,
				/** #__KEEP__ */
				import.meta.url
			);
		}
		promise = allSettled(deps.map((depString) => {
			depString = assetsURL(depString, importerUrl);
			const dep = importMetaResolve(depString);
			const isCss = isCssPreloadUrl(dep);
			return preloadOnce(seen, dep.href, () => {
				if (preloadedHrefs === void 0) {
					preloadedHrefs = {
						all: /* @__PURE__ */ new Set(),
						styles: /* @__PURE__ */ new Set()
					};
					const links = document.getElementsByTagName("link");
					for (let i = links.length - 1; i >= 0; i--) {
						const link = links[i];
						preloadedHrefs.all.add(link.href);
						if (link.rel === "stylesheet") preloadedHrefs.styles.add(link.href);
					}
				}
				const preloadedHrefSet = isCss ? preloadedHrefs.styles : preloadedHrefs.all;
				const failedCssLink = isCss ? failedCssLinks[dep.href] : void 0;
				if (!failedCssLink && preloadedHrefSet.has(dep.href)) return;
				const link = document.createElement("link");
				link.rel = isCss ? "stylesheet" : scriptRel;
				if (!isCss) link.as = "script";
				link.crossOrigin = "";
				link.href = dep.href;
				if (cspNonce) link.setAttribute("nonce", cspNonce);
				if (failedCssLink) delete failedCssLinks[dep.href];
				if (failedCssLink?.isConnected) failedCssLink.replaceWith(link);
				else document.head.appendChild(link);
				if (isCss) return new Promise((res, rej) => {
					const handleSettle = (e) => {
						link.removeEventListener("load", handleSettle);
						link.removeEventListener("error", handleSettle);
						if (e.type === "error") {
							failedCssLinks[dep.href] = link;
							rej(/* @__PURE__ */ new Error(`Unable to preload CSS for ${dep}`));
						} else res(e);
					};
					link.addEventListener("load", handleSettle);
					link.addEventListener("error", handleSettle);
				});
			});
		}).filter((p) => p !== void 0));
	}
	function handlePreloadError(err) {
		const e = new Event("vite:preloadError", { cancelable: true });
		e.payload = err;
		window.dispatchEvent(e);
		if (!e.defaultPrevented) throw err;
	}
	return promise.then((res) => {
		for (const item of res || []) {
			if (item.status !== "rejected") continue;
			handlePreloadError(item.reason);
		}
		return baseModule().catch(handlePreloadError);
	});
};
export { renderHtml as a, renderRagJsonl as c, toTag as d, topicsFor as f, renderFilename as h, EXPORTERS as i, renderObsidianIndex as l, DEFAULT_FILENAME_TEMPLATE as m, require_browser_polyfill as n, inlineText as o, formatStamp as p, summarizeChecks as r, parseMarkdown as s, __vitePreload as t, renderObsidianNote as u };
