(function() {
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
	/** Pull fenced code blocks out of Markdown. */
	function extractCodeBlocks(md) {
		const out = [];
		let open = null;
		for (const line of md.split("\n")) {
			const m = FENCE_LINE.exec(line);
			if (!open) {
				if (m) open = {
					ch: m[1][0],
					len: m[1].length,
					lang: m[2].trim().split(/\s+/)[0] ?? "",
					buf: []
				};
				continue;
			}
			if (m && m[1][0] === open.ch && m[1].length >= open.len && m[2].trim() === "") {
				out.push({
					language: open.lang,
					code: open.buf.join("\n")
				});
				open = null;
			} else open.buf.push(line);
		}
		if (open) out.push({
			language: open.lang,
			code: open.buf.join("\n")
		});
		return out;
	}
	/** Unique http(s) URLs in order of appearance. */
	function extractLinks(md) {
		const seen = /* @__PURE__ */ new Set();
		for (const m of md.matchAll(/https?:\/\/[^\s<>()[\]]+/g)) seen.add(m[0].replace(/[.,;:!?'"*_]+$/, ""));
		return [...seen];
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
	// ../shared/src/dom-to-markdown.ts
	var ELEMENT_NODE = 1;
	var TEXT_NODE = 3;
	var SKIP_TAGS = /* @__PURE__ */ new Set([
		"button",
		"svg",
		"script",
		"style",
		"noscript",
		"template",
		"textarea",
		"select",
		"canvas",
		"iframe",
		"audio",
		"video"
	]);
	var BLOCK_TAGS = /* @__PURE__ */ new Set([
		.../* @__PURE__ */ new Set([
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
		]),
		"ul",
		"ol",
		"pre",
		"table",
		"blockquote",
		"hr",
		"h1",
		"h2",
		"h3",
		"h4",
		"h5",
		"h6"
	]);
	var LIST_START = /^(?:[-*+]|\d+[.)])\s/;
	function elementToMarkdown(root, opts = {}) {
		const ctx = {
			base: opts.baseUrl,
			artifacts: []
		};
		return {
			markdown: renderBlocks(root, ctx).join("\n\n").replace(/\n{3,}/g, "\n\n").trim(),
			artifacts: ctx.artifacts
		};
	}
	/**
	* User messages are rendered by Claude as pre-wrapped plain text, so we keep their text
	* exactly as typed instead of interpreting it as HTML.
	*/
	function elementToPlainText(root) {
		const parts = [];
		const walk = (node) => {
			if (node.nodeType === TEXT_NODE) {
				parts.push(node.nodeValue ?? "");
				return;
			}
			if (node.nodeType !== ELEMENT_NODE) return;
			const el = node;
			if (shouldSkip(el)) return;
			if (el.localName === "br") {
				parts.push("\n");
				return;
			}
			const block = BLOCK_TAGS.has(el.localName);
			if (block && parts.length) parts.push("\n\n");
			el.childNodes.forEach(walk);
			if (block) parts.push("\n\n");
		};
		root.childNodes.forEach(walk);
		return parts.join("").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim();
	}
	function renderBlocks(parent, ctx, hint) {
		const out = [];
		let run = [];
		let langHint = hint;
		const flush = () => {
			if (!run.length) return;
			const md = tidyInline(renderInlineNodes(run, ctx));
			run = [];
			if (md) out.push(escapeLineStart(md));
		};
		for (const node of Array.from(parent.childNodes)) {
			if (node.nodeType === TEXT_NODE) {
				run.push(node);
				continue;
			}
			if (node.nodeType !== ELEMENT_NODE) continue;
			const el = node;
			if (shouldSkip(el)) continue;
			const tag = el.localName;
			if (isMathDisplay(el)) {
				flush();
				out.push(`$$\n${texOf(el)}\n$$`);
				continue;
			}
			if (isArtifactCard(el)) {
				flush();
				out.push(artifactBlock(el, ctx));
				continue;
			}
			if (!BLOCK_TAGS.has(tag)) {
				run.push(el);
				continue;
			}
			flush();
			const label = codeLabel(el);
			if (label) {
				langHint = label;
				continue;
			}
			if (tag === "pre") {
				out.push(renderPre(el, langHint));
				langHint = void 0;
			} else if (tag === "hr") out.push("---");
			else if (/^h[1-6]$/.test(tag)) {
				const text = tidyInline(renderInlineNodes(Array.from(el.childNodes), ctx)).replace(/\s*\n\s*/g, " ");
				if (text) out.push(`${"#".repeat(Number(tag[1]))} ${text}`);
			} else if (tag === "ul" || tag === "ol") {
				const list = renderList(el, ctx);
				if (list) out.push(list);
			} else if (tag === "table") {
				const table = renderTable(el, ctx);
				if (table) out.push(table);
			} else if (tag === "blockquote") {
				const inner = renderBlocks(el, ctx).join("\n\n");
				if (inner) out.push(inner.split("\n").map((l) => l ? `> ${l}` : ">").join("\n"));
			} else {
				out.push(...renderBlocks(el, ctx, langHint));
				langHint = void 0;
			}
		}
		flush();
		return out;
	}
	function renderPre(pre, hint) {
		const code = pre.querySelector("code");
		const classes = `${code?.getAttribute("class") ?? ""} ${pre.getAttribute("class") ?? ""}`;
		const lang = (/(?:^|\s)(?:language|lang)-(\S+)/.exec(classes)?.[1] ?? pre.getAttribute("data-language") ?? hint ?? "").toLowerCase();
		return fence(((code ?? pre).textContent ?? "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/\n+$/, ""), /^[\w+#.-]+$/.test(lang) ? lang : "");
	}
	/**
	* Claude renders the code language as a small label element right before the <pre>.
	* Returns the language if `el` looks like such a label.
	*/
	function codeLabel(el) {
		if (el.localName !== "div" && el.localName !== "span") return null;
		let next = el.nextElementSibling;
		while (next && next.localName !== "pre" && !next.querySelector("pre") && (shouldSkip(next) || !visibleText(next, "").trim())) next = next.nextElementSibling;
		if (!next || !(next.localName === "pre" || next.querySelector("pre"))) return null;
		if (el.querySelector("pre, p, ul, ol, table, h1, h2, h3, h4, h5, h6")) return null;
		const text = visibleText(el, "").trim();
		return /^[\w+#.-]{1,24}$/.test(text) ? text.toLowerCase() : null;
	}
	function renderList(list, ctx) {
		const ordered = list.localName === "ol";
		let n = ordered ? parseInt(list.getAttribute("start") ?? "1", 10) || 1 : 0;
		const items = [];
		for (const li of Array.from(list.children)) {
			if (li.localName !== "li") continue;
			const marker = ordered ? `${n++}. ` : "- ";
			const [first = "", ...rest] = renderBlocks(li, ctx).reduce((acc, b, i) => i === 0 ? b : `${acc}${LIST_START.test(b) ? "\n" : "\n\n"}${b}`, "").split("\n");
			const pad = " ".repeat(marker.length);
			items.push([marker + first, ...rest.map((l) => l ? pad + l : "")].join("\n").trimEnd());
		}
		return items.join("\n");
	}
	function renderTable(table, ctx) {
		const grid = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table).map((tr) => Array.from(tr.children).filter((c) => c.localName === "th" || c.localName === "td").map((cell) => renderBlocks(cell, ctx).join("<br>").replace(/\n/g, "<br>").replace(/\|/g, "\\|")));
		if (!grid.length) return "";
		const cols = Math.max(...grid.map((r) => r.length));
		const pad = (r) => [...r, ...Array(cols - r.length).fill("")];
		const [head, ...body] = grid.map(pad);
		const line = (r) => `| ${r.join(" | ")} |`;
		return [
			line(head),
			line(head.map(() => "---")),
			...body.map(line)
		].join("\n");
	}
	function renderInlineNodes(nodes, ctx) {
		let s = "";
		for (const n of nodes) s += renderInline(n, ctx);
		return s;
	}
	function renderInline(node, ctx) {
		if (node.nodeType === TEXT_NODE) return escapeText((node.nodeValue ?? "").replace(/[\t\n\r\f ]+/g, " "));
		if (node.nodeType !== ELEMENT_NODE) return "";
		const el = node;
		if (shouldSkip(el)) return "";
		if (isMathDisplay(el)) return `$$${texOf(el)}$$`;
		if (isMathInline(el)) return `$${texOf(el)}$`;
		const inner = () => renderInlineNodes(Array.from(el.childNodes), ctx);
		switch (el.localName) {
			case "br": return "  \n";
			case "strong":
			case "b": return wrapMark(inner(), "**");
			case "em":
			case "i": return wrapMark(inner(), "*");
			case "del":
			case "s":
			case "strike": return wrapMark(inner(), "~~");
			case "code": return inlineCode(el.textContent ?? "");
			case "sup": return wrapTag(inner(), "sup");
			case "sub": return wrapTag(inner(), "sub");
			case "a": {
				const text = tidyInline(inner()).replace(/[[\]]/g, "\\$&");
				const href = resolveHref(el.getAttribute("href"), ctx.base);
				if (!href) return text;
				return text ? `[${text}](${href})` : `<${href}>`;
			}
			case "img": {
				const alt = (el.getAttribute("alt") ?? "").trim();
				const src = el.getAttribute("src") ?? "";
				return /^https?:/i.test(src) ? `![${alt}](${src})` : alt ? `*[image: ${alt}]*` : "";
			}
			case "input": return el.getAttribute("type") === "checkbox" ? el.hasAttribute("checked") || el.checked ? "[x] " : "[ ] " : "";
			case "pre": return `\n\n${renderPre(el)}\n\n`;
			default: return BLOCK_TAGS.has(el.localName) ? ` ${inner()} ` : inner();
		}
	}
	function wrapMark(inner, mark) {
		const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
		if (!m || !m[2]) return inner;
		return `${m[1]}${mark}${m[2]}${mark}${m[3]}`;
	}
	function wrapTag(inner, tag) {
		const t = inner.trim();
		return t ? `<${tag}>${t}</${tag}>` : "";
	}
	function inlineCode(text) {
		const s = text.replace(/\n/g, " ");
		if (!s.trim()) return "";
		const runs = (s.match(/`+/g) ?? []).map((r) => r.length);
		let n = 1;
		while (runs.includes(n)) n++;
		const f = "`".repeat(n);
		const pad = /^`|`$/.test(s) ? " " : "";
		return `${f}${pad}${s}${pad}${f}`;
	}
	function resolveHref(href, base) {
		const h = href?.trim();
		if (!h || h.startsWith("#")) return null;
		let abs;
		try {
			const u = new URL(h, base);
			if (!/^(https?|mailto):$/.test(u.protocol)) return null;
			abs = /^[a-z][a-z0-9+.-]*:/i.test(h) ? h : u.href;
		} catch {
			return null;
		}
		return abs.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
	}
	function isMathDisplay(el) {
		return el.classList.contains("katex-display");
	}
	function isMathInline(el) {
		return el.classList.contains("katex");
	}
	function texOf(el) {
		return (el.querySelector("annotation[encoding=\"application/x-tex\"]")?.textContent ?? el.getAttribute("data-latex") ?? el.querySelector(".katex-html")?.textContent ?? el.textContent ?? "").trim();
	}
	function isArtifactCard(el) {
		return el.matches(".artifact-block-cell, [class*=\"artifact-block\"], [data-testid=\"artifact-block\"]");
	}
	function artifactBlock(el, ctx) {
		const title = visibleText(el, "\n").split("\n").map((l) => l.trim()).find(Boolean) ?? "Untitled artifact";
		ctx.artifacts.push({ title });
		return `> **Artifact:** ${title}`;
	}
	function shouldSkip(el) {
		return SKIP_TAGS.has(el.localName) || el.hasAttribute("hidden") || el.classList.contains("sr-only");
	}
	function visibleText(node, sep) {
		const parts = [];
		const walk = (n) => {
			if (n.nodeType === TEXT_NODE) parts.push(n.nodeValue ?? "");
			else if (n.nodeType === ELEMENT_NODE && !shouldSkip(n)) n.childNodes.forEach(walk);
		};
		walk(node);
		return parts.join(sep);
	}
	function escapeText(s) {
		return s.replace(/\\/g, "\\\\").replace(/[`*$<]/g, "\\$&").replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, "\\_");
	}
	/** Stop plain text from accidentally becoming a heading, quote or list. */
	function escapeLineStart(s) {
		return s.replace(/^( {0,3})(#{1,6})(\s)/gm, "$1\\$2$3").replace(/^( {0,3})([>+-])(\s|$)/gm, "$1\\$2$3").replace(/^( {0,3})(\d+)([.)])(\s)/gm, "$1$2\\$3$4");
	}
	function tidyInline(s) {
		return s.replace(/\u00a0/g, " ").replace(/(\S) {2,}(?=\S)/g, "$1 ").replace(/\n[ \t]+/g, "\n").trim();
	}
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
	new Set("a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further get gets got had hadn't has hasn't have haven't having he her here hers herself him himself his how i if in into is isn't it it's its itself just let's like make me more most my myself no nor not now of off on once only or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that that's the their theirs them themselves then there these they this those through to too under until up us use used using very want was wasn't we were weren't what when where which while who whom why will with won't would wouldn't you your yours yourself yourselves yes please thanks thank sure okay ok well need needs one two new here's there's let know see way think file code claude human assistant".split(/\s+/));
	/** Priority order: first spec that finds messages wins. */
	var PARSERS = [{
		id: "dom-v1",
		version: "1.0.0",
		description: "data-testid user messages + font-claude-* assistant messages",
		userMessage: "[data-testid=\"user-message\"]",
		assistantMessage: ".font-claude-response, .font-claude-message",
		title: ["[data-testid=\"chat-title-button\"]"],
		model: ["[data-testid=\"model-selector-dropdown\"]"],
		streaming: "[data-is-streaming=\"true\"]"
	}, {
		id: "dom-heuristic",
		version: "1.0.0",
		description: "substring match on font-user / font-claude classes and *message testids",
		userMessage: "[data-testid*=\"user-message\"], [class*=\"font-user\"]",
		assistantMessage: "[class*=\"font-claude\"], [data-testid*=\"assistant-message\"]",
		title: ["[data-testid*=\"chat-title\"]", "header h1"],
		model: ["[data-testid*=\"model-selector\"]"],
		streaming: "[data-is-streaming=\"true\"]"
	}];
	// ../shared/src/parsers/parse-conversation.ts
	var UUID$1 = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
	function collectTurns(doc, spec) {
		const all = Array.from(doc.querySelectorAll(`${spec.userMessage}, ${spec.assistantMessage}`));
		return all.filter((el) => !all.some((o) => o !== el && o.contains(el))).map((el) => ({
			el,
			role: el.matches(spec.userMessage) ? "user" : "assistant"
		}));
	}
	function firstText(doc, selectors) {
		for (const sel of selectors) {
			const text = doc.querySelector(sel)?.textContent?.replace(/\s+/g, " ").trim();
			if (text) return text;
		}
	}
	function titleFromDocument(doc) {
		const t = doc.title.replace(/\s*[-–|]\s*Claude\s*$/i, "").trim();
		return t && !/^claude$/i.test(t) ? t : void 0;
	}
	function parseConversation(doc, opts = {}) {
		const url = opts.url ?? doc.location?.href ?? "";
		const now = opts.now ?? /* @__PURE__ */ new Date();
		const specs = opts.parsers ?? PARSERS;
		const tried = [];
		let chosen;
		let turns = [];
		for (const spec of specs) {
			const t = collectTurns(doc, spec);
			tried.push({
				id: spec.id,
				version: spec.version,
				turns: t.length
			});
			if (t.length && !chosen) {
				chosen = spec;
				turns = t;
			}
		}
		const spec = chosen ?? specs[0];
		let origin;
		try {
			origin = new URL(url).origin;
		} catch {
			origin = void 0;
		}
		const messages = turns.map(({ el, role }, index) => {
			let markdown;
			let artifacts = [];
			if (role === "user") markdown = elementToPlainText(el);
			else {
				const r = elementToMarkdown(el, { baseUrl: origin });
				markdown = r.markdown;
				artifacts = r.artifacts;
			}
			return {
				index,
				role,
				markdown,
				codeBlocks: extractCodeBlocks(markdown),
				artifacts,
				links: extractLinks(markdown),
				tokenEstimate: estimateTokens(markdown)
			};
		});
		const docTitle = titleFromDocument(doc);
		const pageTitle = spec ? firstText(doc, spec.title) : void 0;
		const title = pageTitle ?? docTitle ?? "Untitled conversation";
		const model = spec ? firstText(doc, spec.model) : void 0;
		const conversation = {
			schemaVersion: 1,
			id: url.match(/\/chat\/([0-9a-f-]{36})/i)?.[1],
			title,
			url,
			model,
			exportedAt: now.toISOString(),
			messages,
			tokenEstimate: messages.reduce((n, m) => n + m.tokenEstimate, 0),
			source: {
				kind: "dom",
				parserId: chosen?.id ?? "none",
				parserVersion: chosen?.version ?? "0"
			}
		};
		const warnings = buildWarnings({
			doc,
			url,
			chosen,
			specs,
			tried,
			messages,
			turns,
			pageTitle,
			model
		});
		return {
			conversation,
			diagnostics: {
				source: "dom",
				parserId: chosen?.id ?? null,
				parserVersion: chosen?.version ?? null,
				pageUrl: url.replace(UUID$1, "<id>").replace(/[?#].*$/, ""),
				messageCount: messages.length,
				userCount: messages.filter((m) => m.role === "user").length,
				assistantCount: messages.filter((m) => m.role === "assistant").length,
				emptyMessages: messages.filter((m) => !m.markdown.trim()).length,
				tokenEstimate: conversation.tokenEstimate,
				tried,
				warnings
			}
		};
	}
	function buildWarnings(a) {
		const w = [];
		if (!/\/chat\/[0-9a-f-]{36}/i.test(a.url)) w.push("This does not look like a conversation page (expected /chat/<id>).");
		if (!a.messages.length) {
			w.push("No messages found. Wait for the chat to finish loading; if it persists the Claude UI may have changed.");
			return w;
		}
		if (a.chosen && a.chosen !== a.specs[0]) w.push(`Primary parser matched nothing; used fallback "${a.chosen.id}". The Claude UI may have changed.`);
		const best = Math.max(...a.tried.map((t) => t.turns));
		if (a.chosen && best > a.messages.length) w.push(`Another parser found more messages (${best} vs ${a.messages.length}). Some messages may be missing.`);
		if (a.chosen && a.doc.querySelector(a.chosen.streaming)) w.push("Claude is still responding; the last message may be incomplete.");
		if (a.messages[0].role !== "user") w.push("First message is not from the user.");
		const repeats = a.messages.filter((m, i) => i > 0 && m.role === a.messages[i - 1].role).length;
		if (repeats) w.push(`${repeats} place(s) where the same role appears twice in a row; turns may be merged or missed.`);
		const empty = a.messages.filter((m) => !m.markdown.trim()).length;
		if (empty) w.push(`${empty} message(s) came out empty.`);
		if (!a.pageTitle) w.push("Title not found on the page; used the browser tab title.");
		if (!a.model) w.push("Model name not found on the page.");
		return w;
	}
	// ../shared/src/api/client.ts
	var ApiError = class extends Error {
		status;
		constructor(message, status) {
			super(message);
			this.status = status;
			this.name = "ApiError";
		}
	};
	var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	function conversationIdFromUrl(url) {
		return /\/chat\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(url)?.[1] ?? null;
	}
	function orgIdFromCookie(cookie) {
		const raw = /(?:^|;\s*)lastActiveOrg=([^;]+)/.exec(cookie)?.[1];
		if (!raw) return null;
		try {
			const v = decodeURIComponent(raw);
			return UUID.test(v) ? v : null;
		} catch {
			return null;
		}
	}
	async function getJson(deps, path) {
		let res;
		try {
			res = await deps.fetch(`${deps.origin}${path}`, {
				method: "GET",
				credentials: "include",
				headers: { Accept: "application/json" }
			});
		} catch (e) {
			throw new ApiError(`Network error: ${e instanceof Error ? e.message : String(e)}`);
		}
		if (!res.ok) throw new ApiError(`Could not fetch conversation data (HTTP ${res.status}).`, res.status);
		try {
			return await res.json();
		} catch {
			throw new ApiError("Claude returned something that is not JSON.", res.status);
		}
	}
	/** `lastActiveOrg` cookie first; otherwise ask the organizations endpoint and prefer a chat-capable org. */
	async function resolveOrgId(deps) {
		const fromCookie = orgIdFromCookie(deps.cookie);
		if (fromCookie) return fromCookie;
		const orgs = await getJson(deps, "/api/organizations");
		if (!Array.isArray(orgs) || !orgs.length) throw new ApiError("No Claude organization found for this session.");
		const list = orgs;
		const pick = list.find((o) => o.uuid && o.capabilities?.includes("chat")) ?? list.find((o) => o.uuid);
		if (!pick?.uuid) throw new ApiError("No Claude organization found for this session.");
		return pick.uuid;
	}
	async function fetchConversation(deps, conversationId) {
		const conv = await getJson(deps, `/api/organizations/${await resolveOrgId(deps)}/chat_conversations/${conversationId}?tree=true&rendering_mode=messages&render_all_tools=true`);
		if (!conv || typeof conv !== "object" || !Array.isArray(conv.chat_messages)) throw new ApiError("Unexpected conversation format (no chat_messages).");
		return conv;
	}
	// ../shared/src/api/tree.ts
	/**
	* API CONTRACT: conversations are a tree. Each message has `uuid` + `parent_message_uuid`, and the
	* conversation names the active leaf in `current_leaf_message_uuid`. Walking leaf -> root yields the
	* branch the user currently sees; abandoned regenerations/edits are dropped.
	* Fallback (no usable leaf): every message sorted by `index`, then `created_at`.
	*/
	function getOrderedMessages(data) {
		const all = data.chat_messages ?? [];
		const byUuid = new Map(all.map((m) => [m.uuid, m]));
		const leaf = data.current_leaf_message_uuid;
		if (leaf && byUuid.has(leaf)) {
			const chain = [];
			const visited = /* @__PURE__ */ new Set();
			let cur = byUuid.get(leaf);
			while (cur && !visited.has(cur.uuid)) {
				visited.add(cur.uuid);
				chain.push(cur);
				cur = cur.parent_message_uuid ? byUuid.get(cur.parent_message_uuid) : void 0;
			}
			if (chain.length) return chain.reverse();
		}
		return [...all].sort((a, b) => (a.index ?? 0) - (b.index ?? 0) || Date.parse(a.created_at ?? "") - Date.parse(b.created_at ?? "") || 0);
	}
	// ../shared/src/api/artifacts.ts
	var str$1 = (v) => typeof v === "string" ? v : void 0;
	/**
	* API CONTRACT: artifacts are `tool_use` blocks named `artifacts` whose `input` has
	* `{ id, command: create | rewrite | update, type, title, language, content, old_str, new_str }`.
	* We fold all edits in conversation order so each artifact can be rendered once, in its final form.
	*/
	function foldArtifacts(messages) {
		const artifacts = /* @__PURE__ */ new Map();
		const warnings = [];
		messages.forEach((msg, mi) => {
			(msg.content ?? []).forEach((block, bi) => {
				if (block.type !== "tool_use" || block.name !== "artifacts") return;
				const input = block.input ?? {};
				const id = str$1(input.id);
				if (!id) return;
				const command = str$1(input.command) ?? (str$1(input.content) !== void 0 ? "create" : "");
				const prev = artifacts.get(id);
				const lastEdit = {
					msg: mi,
					block: bi
				};
				if (command === "create" || command === "rewrite") artifacts.set(id, {
					id,
					title: str$1(input.title) ?? prev?.title ?? "Untitled artifact",
					type: str$1(input.type) ?? prev?.type,
					language: str$1(input.language) ?? prev?.language,
					content: str$1(input.content) ?? "",
					lastEdit
				});
				else if (command === "update") {
					const oldStr = str$1(input.old_str);
					const newStr = str$1(input.new_str);
					if (!prev) warnings.push(`Artifact "${id}" was updated but its creation is not on the exported branch; skipped.`);
					else if (oldStr === void 0 || newStr === void 0 || !prev.content.includes(oldStr)) {
						warnings.push(`An update to artifact "${prev.title}" could not be applied; showing the last version that could.`);
						prev.lastEdit = lastEdit;
					} else {
						prev.content = prev.content.replace(oldStr, () => newStr);
						prev.title = str$1(input.title) ?? prev.title;
						prev.lastEdit = lastEdit;
					}
				}
			});
		});
		return {
			artifacts,
			warnings
		};
	}
	// ../shared/src/api/renderer.ts
	var MIME_LANG = {
		"text/markdown": "markdown",
		"text/html": "html",
		"application/vnd.ant.mermaid": "mermaid",
		"application/vnd.ant.react": "jsx",
		"image/svg+xml": "svg"
	};
	var EXT_LANG = {
		py: "python",
		js: "javascript",
		mjs: "javascript",
		cjs: "javascript",
		jsx: "jsx",
		ts: "typescript",
		tsx: "tsx",
		json: "json",
		css: "css",
		scss: "scss",
		html: "html",
		htm: "html",
		md: "markdown",
		sql: "sql",
		sh: "bash",
		bash: "bash",
		zsh: "bash",
		yml: "yaml",
		yaml: "yaml",
		xml: "xml",
		java: "java",
		c: "c",
		h: "c",
		cpp: "cpp",
		cs: "csharp",
		go: "go",
		rs: "rust",
		rb: "ruby",
		php: "php",
		swift: "swift",
		kt: "kotlin",
		toml: "toml",
		svg: "svg",
		csv: "csv",
		ini: "ini"
	};
	/** Fence language for an artifact `type` (MIME-like) and optional `language`. */
	function languageForArtifact(type, language) {
		if (type === "application/vnd.ant.code") return language ?? "";
		return type && MIME_LANG[type] || language || "";
	}
	function languageForPath(path) {
		const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase();
		return ext && EXT_LANG[ext] || "";
	}
	var str = (v) => typeof v === "string" ? v : void 0;
	var body = (s) => s.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
	/**
	* API CONTRACT: how a message was cut short. Only an explicit flag counts; `stop_sequence` is the
	* normal end of a reply and must NOT be treated as an interruption.
	*/
	function isInterrupted(msg) {
		return msg.interrupted === true || msg.stop_reason === "user_canceled" || msg.stop_reason === "interrupted";
	}
	function labeled(label, code, lang) {
		return `**${label}**\n\n${fence(body(code), lang)}`;
	}
	/**
	* API CONTRACT: which tool calls become visible content.
	*  - `artifacts`               -> "Artifact: <title>" (rendered once, at its final edit)
	*  - `create_file`             -> "File: <path>"
	*  - `visualize:show_widget`   -> "Widget: <title>"
	* Everything else (web_search, bash, str_replace, view, ...) is skipped.
	*/
	function renderToolUse(block, pos, fold, refs) {
		const input = block.input ?? {};
		switch (block.name) {
			case "artifacts": {
				const id = str(input.id);
				const art = id ? fold.artifacts.get(id) : void 0;
				if (!art || art.lastEdit.msg !== pos.msg || art.lastEdit.block !== pos.block) return null;
				const language = languageForArtifact(art.type, art.language);
				refs.push({
					title: art.title,
					kind: "artifact",
					language,
					content: art.content
				});
				return labeled(`Artifact: ${art.title}`, art.content, language);
			}
			case "create_file": {
				const path = str(input.path) ?? "file";
				const text = str(input.file_text);
				if (text === void 0) return null;
				const language = languageForPath(path);
				refs.push({
					title: path,
					kind: "file",
					language,
					content: text
				});
				return labeled(`File: ${path}`, text, language);
			}
			case "visualize:show_widget": {
				const code = str(input.widget_code);
				if (code === void 0) return null;
				const title = str(input.title) ?? "widget";
				const language = /^\s*<svg[\s>]/i.test(code) ? "svg" : "html";
				refs.push({
					title,
					kind: "widget",
					language,
					content: code
				});
				return labeled(`Widget: ${title}`, code, language);
			}
			default: return null;
		}
	}
	function fmtSize(n) {
		if (typeof n !== "number" || n < 0) return void 0;
		return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
	}
	var meta = (...parts) => parts.filter(Boolean).join(" · ");
	function renderAttachments(attachments = [], files = []) {
		const out = [];
		for (const a of attachments) {
			const name = a.file_name ?? "attachment";
			const label = meta(`Attachment: ${name}`, a.file_type, fmtSize(a.file_size));
			if (a.extracted_content) out.push(labeled(label, a.extracted_content, languageForPath(name)));
			else out.push(`*[${label}]*`);
		}
		for (const f of files) {
			const name = f.file_name ?? "file";
			const isImage = f.file_kind === "image" || /^image\//.test(f.mime_type ?? f.file_type ?? "");
			out.push(`*[${meta(`${isImage ? "Image" : "File"}: ${name}`, !isImage ? f.file_type ?? f.mime_type : void 0)}]*`);
		}
		return out;
	}
	/** Render one API message. Returns an empty markdown string when nothing visible is left. */
	function renderMessage(msg, pos, fold, opts = {}) {
		const artifacts = [];
		const parts = [...renderAttachments(msg.attachments, msg.files_v2 ?? msg.files)];
		(msg.content?.length ? msg.content : msg.text ? [{
			type: "text",
			text: msg.text
		}] : []).forEach((block, bi) => {
			if (block.type === "text") {
				const t = (block.text ?? "").replace(/^\s*\n/, "").trimEnd();
				if (t) parts.push(t);
			} else if (block.type === "tool_use") {
				const r = renderToolUse(block, {
					msg: pos,
					block: bi
				}, fold, artifacts);
				if (r) parts.push(r);
			} else if (block.type === "thinking" && opts.includeThinking && block.thinking) parts.push(`> **Thinking**\n>\n${block.thinking.trim().split("\n").map((l) => l ? `> ${l}` : ">").join("\n")}`);
		});
		if (!parts.length) return {
			markdown: "",
			artifacts: []
		};
		if (isInterrupted(msg)) parts.push("*[Response interrupted]*");
		else if (msg.truncated === true) parts.push("*[Response truncated]*");
		return {
			markdown: parts.join("\n\n"),
			artifacts
		};
	}
	// ../shared/src/api/conversation.ts
	var API_PARSER_ID = "api-v1";
	var API_PARSER_VERSION = "1.0.0";
	/** Turn Claude's conversation JSON into our `Conversation` (active branch only). */
	function conversationFromApi(data, opts) {
		const ordered = getOrderedMessages(data);
		const fold = foldArtifacts(ordered);
		const warnings = [...fold.warnings];
		const messages = [];
		ordered.forEach((msg, pos) => {
			const role = msg.sender === "human" ? "user" : msg.sender === "assistant" ? "assistant" : null;
			if (!role) {
				warnings.push(`Skipped a message from unknown sender "${msg.sender}".`);
				return;
			}
			const { markdown, artifacts } = renderMessage(msg, pos, fold, opts);
			if (!markdown) return;
			messages.push({
				index: messages.length,
				role,
				markdown,
				codeBlocks: extractCodeBlocks(markdown),
				artifacts,
				links: extractLinks(markdown),
				tokenEstimate: estimateTokens(markdown),
				createdAt: msg.created_at
			});
		});
		if (!messages.length) warnings.push("No messages found.");
		const conversation = {
			schemaVersion: 1,
			id: data.uuid,
			title: data.name?.trim() || "Untitled conversation",
			url: opts.url,
			model: data.model || void 0,
			createdAt: data.created_at,
			updatedAt: data.updated_at,
			exportedAt: (opts.now ?? /* @__PURE__ */ new Date()).toISOString(),
			messages,
			tokenEstimate: messages.reduce((n, m) => n + m.tokenEstimate, 0),
			source: {
				kind: "api",
				parserId: API_PARSER_ID,
				parserVersion: API_PARSER_VERSION
			}
		};
		return {
			conversation,
			diagnostics: {
				source: "api",
				parserId: API_PARSER_ID,
				parserVersion: API_PARSER_VERSION,
				pageUrl: opts.url.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>").replace(/[?#].*$/, ""),
				messageCount: messages.length,
				userCount: messages.filter((m) => m.role === "user").length,
				assistantCount: messages.filter((m) => m.role === "assistant").length,
				emptyMessages: 0,
				tokenEstimate: conversation.tokenEstimate,
				tried: [],
				warnings
			}
		};
	}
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
	// ../shared/src/page/download.ts
	/** Save text or bytes as a file through a local blob URL. Needs no extension permission and sends nothing anywhere. */
	function saveTextFile(doc, data, filename, mime) {
		const url = URL.createObjectURL(new Blob([data], { type: mime }));
		const a = doc.createElement("a");
		a.href = url;
		a.download = filename;
		a.style.display = "none";
		doc.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1e4);
	}
	// ../shared/src/page/toast.ts
	var HOST_ID = "cce-toast-host";
	/** Small, self-contained notification (shadow DOM, so claude.ai's styles cannot touch it). */
	function showToast(doc, message, opts = {}) {
		const { kind = "info", ms = 4e3 } = opts;
		let host = doc.getElementById(HOST_ID);
		if (!host) {
			host = doc.createElement("div");
			host.id = HOST_ID;
			host.style.cssText = "all:initial;position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;";
			host.attachShadow({ mode: "open" });
			doc.documentElement.append(host);
		}
		const root = host.shadowRoot;
		root.replaceChildren();
		const style = doc.createElement("style");
		style.textContent = `
    .t{font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:10px 16px;border-radius:8px;max-width:min(90vw,420px);
       background:#14181f;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.25);border:1px solid #3a4452}
    .t.error{background:#7a1f1f;border-color:#a33}
    @media (prefers-color-scheme:dark){.t{background:#e8ecf1;color:#14181f;border-color:#b8c0cc}.t.error{background:#ffd9d9;color:#5c0f0f;border-color:#d66}}`;
		const el = doc.createElement("div");
		el.className = `t ${kind}`;
		el.setAttribute("role", kind === "error" ? "alert" : "status");
		el.textContent = message;
		root.append(style, el);
		setTimeout(() => {
			if (root.contains(el)) root.replaceChildren();
		}, ms);
	}
	// ../shared/src/contract/validate.ts
	var KNOWN_BLOCKS = /* @__PURE__ */ new Set([
		"text",
		"thinking",
		"redacted_thinking",
		"tool_use",
		"tool_result",
		"server_tool_use",
		"web_search_tool_result",
		"image",
		"document",
		"token_budget"
	]);
	var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
	var list = (s) => [...s].sort().join(", ") || "none";
	function validateConversation(data) {
		const issues = [];
		const stats = {
			messages: 0,
			onBranch: null,
			blockTypes: [],
			tools: [],
			senders: []
		};
		if (!isObj(data)) {
			issues.push({
				level: "fail",
				message: "The conversation response is not a JSON object."
			});
			return {
				issues,
				stats
			};
		}
		const msgs = data.chat_messages;
		if (!Array.isArray(msgs)) {
			issues.push({
				level: "fail",
				message: `"chat_messages" is missing; the response has these top-level fields instead: ${list(Object.keys(data))}.`
			});
			return {
				issues,
				stats
			};
		}
		stats.messages = msgs.length;
		const uuids = /* @__PURE__ */ new Set();
		const senders = /* @__PURE__ */ new Set();
		const blockTypes = /* @__PURE__ */ new Set();
		const tools = /* @__PURE__ */ new Set();
		let noUuid = 0, noContent = 0, badBlocks = 0, danglingParents = 0;
		for (const m of msgs) {
			if (!isObj(m)) {
				noUuid++;
				continue;
			}
			if (typeof m.uuid === "string") uuids.add(m.uuid);
			else noUuid++;
			if (typeof m.sender === "string") senders.add(m.sender);
			if (Array.isArray(m.content)) for (const b of m.content) {
				if (!isObj(b) || typeof b.type !== "string") {
					badBlocks++;
					continue;
				}
				blockTypes.add(b.type);
				if (b.type === "tool_use" && typeof b.name === "string") tools.add(b.name);
			}
			else if (typeof m.text !== "string") noContent++;
		}
		for (const m of msgs) if (isObj(m) && typeof m.parent_message_uuid === "string" && !uuids.has(m.parent_message_uuid)) danglingParents++;
		stats.blockTypes = [...blockTypes].sort();
		stats.tools = [...tools].sort();
		stats.senders = [...senders].sort();
		if (noUuid) issues.push({
			level: "warn",
			message: `${noUuid} message(s) have no "uuid"; the active branch cannot be followed for them.`
		});
		const oddSenders = [...senders].filter((s) => s !== "human" && s !== "assistant");
		if (oddSenders.length) issues.push({
			level: "warn",
			message: `Unexpected "sender" values: ${list(oddSenders)} (expected human, assistant). Those messages are skipped.`
		});
		if (!senders.has("human") && msgs.length) issues.push({
			level: "warn",
			message: "No message has sender \"human\"."
		});
		if (noContent) issues.push({
			level: "warn",
			message: `${noContent} message(s) have neither a "content" array nor "text".`
		});
		if (badBlocks) issues.push({
			level: "warn",
			message: `${badBlocks} content block(s) have no string "type".`
		});
		const unknownBlocks = [...blockTypes].filter((t) => !KNOWN_BLOCKS.has(t));
		if (unknownBlocks.length) issues.push({
			level: "warn",
			message: `New content block types: ${list(unknownBlocks)}. They are ignored, so something may be missing from exports.`
		});
		if (danglingParents) issues.push({
			level: "warn",
			message: `${danglingParents} message(s) point to a parent that is not in the response.`
		});
		const leaf = data.current_leaf_message_uuid;
		if (typeof leaf !== "string") issues.push({
			level: "warn",
			message: "No \"current_leaf_message_uuid\": exports fall back to message order, so edited or regenerated branches may be mixed in."
		});
		else if (!uuids.has(leaf)) issues.push({
			level: "warn",
			message: "\"current_leaf_message_uuid\" does not match any message; falling back to message order."
		});
		else {
			const byUuid = new Map(msgs.filter(isObj).map((m) => [m.uuid, m]));
			const seen = /* @__PURE__ */ new Set();
			for (let cur = byUuid.get(leaf); cur && !seen.has(cur.uuid); cur = byUuid.get(cur.parent_message_uuid)) seen.add(cur.uuid);
			stats.onBranch = seen.size;
		}
		return {
			issues,
			stats
		};
	}
	// ../shared/src/page/load-conversation.ts
	/** An error whose message is safe to show to the user as-is. */
	var ExportError = class extends Error {
		constructor(message) {
			super(message);
			this.name = "ExportError";
		}
	};
	/**
	* Read the open conversation. Primary path: Claude's JSON API (full history, active branch, artifacts).
	* If that fails or comes back empty, fall back to parsing the page, and say so in the diagnostics.
	*/
	async function loadConversation(env, opts = {}) {
		const url = env.location.href;
		const id = conversationIdFromUrl(url);
		if (!id) throw new ExportError("Open a Claude conversation before exporting.");
		let apiError;
		try {
			const data = await fetchConversation({
				fetch: env.fetch,
				cookie: env.document.cookie,
				origin: env.location.origin
			}, id);
			const result = conversationFromApi(data, {
				url,
				now: opts.now,
				includeThinking: opts.includeThinking
			});
			if (result.conversation.messages.length) {
				for (const i of validateConversation(data).issues) result.diagnostics.warnings.push(`Claude's data format may have changed: ${i.message}`);
				return result;
			}
			apiError = "the API returned no messages";
		} catch (e) {
			apiError = e instanceof ApiError || e instanceof Error ? e.message : String(e);
		}
		const dom = parseConversation(env.document, {
			url,
			now: opts.now
		});
		dom.diagnostics.source = "dom-fallback";
		dom.diagnostics.apiError = apiError;
		dom.diagnostics.warnings.unshift(`Could not read the conversation from Claude's API (${apiError}). Used the page instead: only messages loaded in the page are included, and there are no timestamps or artifact contents.`);
		return dom;
	}
	// src/main.ts
	var MD = "text/markdown;charset=utf-8";
	async function main() {
		if (window.__cceRunning) return;
		window.__cceRunning = true;
		try {
			showToast(document, "Fetching conversation…", { ms: 2500 });
			const { conversation, diagnostics } = await loadConversation({
				document,
				location,
				fetch: (...a) => window.fetch(...a)
			});
			if (!conversation.messages.length) throw new ExportError("No messages found.");
			for (const w of diagnostics.warnings) console.warn("[claude-chat-exporter]", w);
			const n = conversation.messages.length;
			const note = diagnostics.warnings.length ? ` (${diagnostics.warnings.length} warning${diagnostics.warnings.length > 1 ? "s" : ""}, see console)` : "";
			if (window.CCE_MODE === "context") {
				const text = renderContextPrompt(conversation);
				try {
					await navigator.clipboard.writeText(text);
					return showToast(document, `Copied ${n} messages. Paste them into ChatGPT, Gemini or another Claude chat.${note}`);
				} catch {
					const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, "md", "context");
					saveTextFile(document, text, name, MD);
					return showToast(document, `Clipboard was blocked, so ${name} was downloaded instead.`);
				}
			}
			const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, "md");
			saveTextFile(document, renderMarkdown(conversation), name, MD);
			showToast(document, `Exported ${n} messages: ${name}${note}`);
		} catch (e) {
			showToast(document, e instanceof ExportError ? e.message : `Export failed: ${e instanceof Error ? e.message : String(e)}`, {
				kind: "error",
				ms: 8e3
			});
		} finally {
			window.__cceRunning = false;
		}
	}
	main();
})();
