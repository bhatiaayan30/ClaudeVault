const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./bulk-vhZm8idS.js","./jsx-runtime-Bw9-pZJw.js","./rolldown-runtime-C78Zp_UF.js","./preload-helper-4ijsTzal.js"])))=>i.map(i=>d[i]);
import { a as renderHtml, t as __vitePreload } from "./preload-helper-4ijsTzal.js";
import { d as saveTextFile, g as require_react, h as require_client, l as requestFromTab, n as loadSettings, s as findClaudeTab, t as require_jsx_runtime } from "./jsx-runtime-Bw9-pZJw.js";
// ../shared/src/vault/idb.ts
var META = "meta";
var CONVS = "convs";
var done = (r) => new Promise((res, rej) => {
	r.onsuccess = () => res(r.result);
	r.onerror = () => rej(r.error);
});
var finish = (t) => new Promise((res, rej) => {
	t.oncomplete = () => res();
	t.onerror = () => rej(t.error);
	t.onabort = () => rej(t.error);
});
/** The vault key: the conversation id, or (page-read conversations have none) a stable id from the address or title. */
/** True when two ISO timestamps are the same instant (to the second), however they are formatted. */
function sameInstant(a, b) {
	const x = Date.parse(a ?? "");
	const y = Date.parse(b ?? "");
	return !Number.isNaN(x) && !Number.isNaN(y) && Math.abs(x - y) < 1e3;
}
/** Is this conversation (as the list shows it) missing from the vault, or changed since it was saved? */
function needsSync(listUpdatedAt, saved) {
	if (!saved) return true;
	return !sameInstant(listUpdatedAt, saved.syncMarker ?? saved.updatedAt);
}
function vaultId(c) {
	if (c.id) return c.id;
	return /\/chat\/([^/?#]+)/.exec(c.url)?.[1] ?? `local-${c.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}`;
}
function openVault(factory, name = "cce-vault") {
	return new Promise((resolve, reject) => {
		const open = factory.open(name, 1);
		open.onupgradeneeded = () => {
			const db = open.result;
			db.createObjectStore(META, { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
			db.createObjectStore(CONVS, { keyPath: "id" });
		};
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			resolve({
				async put(c, now = /* @__PURE__ */ new Date(), syncMarker) {
					const meta = {
						id: vaultId(c),
						syncMarker,
						title: c.title,
						model: c.model,
						createdAt: c.createdAt,
						updatedAt: c.updatedAt,
						savedAt: now.toISOString(),
						messageCount: c.messages.length,
						tokenEstimate: c.tokenEstimate
					};
					const t = db.transaction([META, CONVS], "readwrite");
					t.objectStore(META).put(meta);
					t.objectStore(CONVS).put({
						id: meta.id,
						conversation: c
					});
					await finish(t);
					return meta;
				},
				async get(id) {
					const t = db.transaction([META, CONVS], "readonly");
					const [meta, conv] = await Promise.all([done(t.objectStore(META).get(id)), done(t.objectStore(CONVS).get(id))]);
					return meta && conv ? {
						...meta,
						conversation: conv.conversation
					} : void 0;
				},
				async delete(id) {
					const t = db.transaction([META, CONVS], "readwrite");
					t.objectStore(META).delete(id);
					t.objectStore(CONVS).delete(id);
					await finish(t);
				},
				async clear() {
					const t = db.transaction([META, CONVS], "readwrite");
					t.objectStore(META).clear();
					t.objectStore(CONVS).clear();
					await finish(t);
				},
				async list() {
					return (await done(db.transaction(META, "readonly").objectStore(META).getAll())).sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt) || a.title.localeCompare(b.title));
				},
				async all() {
					const t = db.transaction([META, CONVS], "readonly");
					const [metas, convs] = await Promise.all([done(t.objectStore(META).getAll()), done(t.objectStore(CONVS).getAll())]);
					const byId = new Map(convs.map((c) => [c.id, c.conversation]));
					return metas.flatMap((m) => byId.has(m.id) ? [{
						...m,
						conversation: byId.get(m.id)
					}] : []).sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt));
				},
				close: () => db.close()
			});
		};
	});
}
// ../shared/src/vault/search.ts
function toDoc(id, c) {
	return {
		id,
		title: c.title,
		titleLower: c.title.toLowerCase(),
		model: c.model,
		createdAt: c.createdAt,
		updatedAt: c.updatedAt,
		hasArtifact: c.messages.some((m) => m.artifacts.length > 0),
		messages: c.messages.map((m) => ({
			index: m.index,
			role: m.role,
			text: m.markdown,
			lower: m.markdown.toLowerCase(),
			hasCode: m.codeBlocks.length > 0
		}))
	};
}
function parseQuery(query) {
	const q = {
		terms: [],
		phrases: [],
		inTitle: false,
		hasCode: false,
		hasArtifact: false
	};
	const re = /"([^"]+)"|(\S+)/g;
	for (let m = re.exec(query); m; m = re.exec(query)) {
		if (m[1] !== void 0) {
			q.phrases.push(m[1].toLowerCase());
			continue;
		}
		const tok = m[2];
		const f = /^(model|from|after|before|in|has):(.*)$/i.exec(tok);
		if (!f) {
			q.terms.push(tok.toLowerCase());
			continue;
		}
		const key = f[1].toLowerCase();
		const val = f[2].toLowerCase();
		if (key === "model" && val) q.model = val;
		else if (key === "from") q.from = /^(me|you|human|user)$/.test(val) ? "user" : /^(claude|assistant|ai)$/.test(val) ? "assistant" : void 0;
		else if (key === "after" || key === "before") {
			const t = Date.parse(`${val}T${key === "after" ? "00:00:00" : "23:59:59"}Z`);
			if (!Number.isNaN(t)) q[key] = t;
		} else if (key === "in" && val === "title") q.inTitle = true;
		else if (key === "has" && val === "code") q.hasCode = true;
		else if (key === "has" && val === "artifact") q.hasArtifact = true;
		else q.terms.push(tok.toLowerCase());
	}
	return q;
}
var count = (hay, needle, cap) => {
	let n = 0;
	for (let i = hay.indexOf(needle); i >= 0 && n < cap; i = hay.indexOf(needle, i + needle.length)) n++;
	return n;
};
function highlight(text, needles) {
	const lower = text.toLowerCase();
	const marks = [];
	for (const n of needles) for (let i = lower.indexOf(n); i >= 0; i = lower.indexOf(n, i + n.length)) marks.push([i, i + n.length]);
	marks.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
	const parts = [];
	let at = 0;
	for (const [s, e] of marks) {
		if (s < at) continue;
		if (s > at) parts.push({
			text: text.slice(at, s),
			match: false
		});
		parts.push({
			text: text.slice(s, e),
			match: true
		});
		at = e;
	}
	if (at < text.length) parts.push({
		text: text.slice(at),
		match: false
	});
	return parts;
}
function snippet(text, needles) {
	const lower = text.toLowerCase();
	const first = needles.map((n) => lower.indexOf(n)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
	const start = Math.max(0, first - 70);
	const end = Math.min(text.length, first + 110);
	const body = text.slice(start, end).replace(/\s+/g, " ");
	return highlight(`${start > 0 ? "…" : ""}${body}${end < text.length ? "…" : ""}`, needles);
}
function searchDocs(docs, query, opts = {}) {
	const { limit = 100, snippetsPer = 3 } = opts;
	const q = parseQuery(query);
	const needles = [...q.terms, ...q.phrases];
	const hits = [];
	for (const d of docs) {
		if (q.model && !(d.model ?? "").toLowerCase().includes(q.model)) continue;
		const when = Date.parse(d.updatedAt ?? d.createdAt ?? "");
		if (q.after !== void 0 && !(when >= q.after)) continue;
		if (q.before !== void 0 && !(when <= q.before)) continue;
		if (q.hasArtifact && !d.hasArtifact) continue;
		const msgs = d.messages.filter((m) => (!q.from || m.role === q.from) && (!q.hasCode || m.hasCode));
		if (q.hasCode && !msgs.length) continue;
		if (q.from && !msgs.length) continue;
		let score = 0;
		let ok = true;
		for (const n of needles) {
			const inTitle = d.titleLower.includes(n);
			const inMsgs = q.inTitle ? 0 : msgs.reduce((a, m) => a + count(m.lower, n, 3), 0);
			if (!inTitle && !inMsgs) {
				ok = false;
				break;
			}
			score += (inTitle ? 5 : 0) + Math.min(inMsgs, 6) + (q.phrases.includes(n) ? 4 : 0);
		}
		if (!ok) continue;
		const snippets = [];
		if (needles.length && !q.inTitle) {
			const ranked = msgs.map((m) => ({
				m,
				n: needles.reduce((a, x) => a + (m.lower.includes(x) ? 1 : 0), 0)
			})).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.m.index - b.m.index).slice(0, snippetsPer);
			for (const { m } of ranked.sort((a, b) => a.m.index - b.m.index)) snippets.push({
				messageIndex: m.index,
				role: m.role,
				parts: snippet(m.text, needles)
			});
		}
		hits.push({
			id: d.id,
			title: d.title,
			titleParts: highlight(d.title, needles),
			score,
			snippets,
			updatedAt: d.updatedAt ?? d.createdAt,
			model: d.model,
			messageCount: d.messages.length
		});
	}
	return hits.sort((a, b) => b.score - a.score || Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? "") || a.title.localeCompare(b.title)).slice(0, limit);
}
// src/popup/VaultApp.tsx
var import_client = require_client();
var import_react = require_react();
var import_jsx_runtime = require_jsx_runtime();
var FORMATS = [
	{
		id: "md",
		label: "Markdown",
		hint: "One .md per conversation"
	},
	{
		id: "obsidian",
		label: "Obsidian vault",
		hint: "Notes with properties, tags, related-note links and an index"
	},
	{
		id: "notion",
		label: "Notion import",
		hint: "Markdown pages plus a CSV database (Import > Markdown & CSV)"
	},
	{
		id: "rag",
		label: "RAG chunks (JSONL)",
		hint: "Embedding-ready chunks of every message"
	},
	{
		id: "context",
		label: "Context prompts",
		hint: "Paste-ready prompts for other AIs"
	},
	{
		id: "json",
		label: "JSON",
		hint: "Full structured data"
	},
	{
		id: "html",
		label: "HTML",
		hint: "Standalone, styled pages"
	},
	{
		id: "docx",
		label: "DOCX",
		hint: "Word documents"
	},
	{
		id: "txt",
		label: "TXT",
		hint: "Plain text"
	},
	{
		id: "csv",
		label: "CSV",
		hint: "One row per message"
	}
];
var DELAYS = [
	300,
	600,
	1e3,
	2e3
];
var SPLITS = [
	25,
	100,
	250
];
/** `vault.html?splitKb=6` forces tiny parts so the splitting path can be tested end to end (like `popup.html?tab=claude`). */
var DEV_SPLIT_KB = Number(new URLSearchParams(location.search).get("splitKb")) || 0;
var errMsg = (e) => e instanceof Error ? e.message : String(e);
var day = (iso) => iso ? iso.slice(0, 10) : "";
function VaultApp() {
	const [tab, setTab] = (0, import_react.useState)("live");
	const [tabId, setTabId] = (0, import_react.useState)(null);
	const [list, setList] = (0, import_react.useState)([]);
	const [loadingList, setLoadingList] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)("");
	const [meta, setMeta] = (0, import_react.useState)([]);
	const [docs, setDocs] = (0, import_react.useState)([]);
	const [selected, setSelected] = (0, import_react.useState)(/* @__PURE__ */ new Set());
	const [vaultSelected, setVaultSelected] = (0, import_react.useState)(/* @__PURE__ */ new Set());
	const [f, setF] = (0, import_react.useState)({
		q: "",
		model: "",
		after: "",
		before: ""
	});
	const [query, setQuery] = (0, import_react.useState)("");
	const [format, setFormat] = (0, import_react.useState)("obsidian");
	const [alsoSave, setAlsoSave] = (0, import_react.useState)(true);
	const [delay, setDelay] = (0, import_react.useState)(600);
	const [progress, setProgress] = (0, import_react.useState)(null);
	const [running, setRunning] = (0, import_react.useState)(false);
	const [failures, setFailures] = (0, import_react.useState)([]);
	const [status, setStatus] = (0, import_react.useState)("");
	const [confirmClear, setConfirmClear] = (0, import_react.useState)(false);
	const [usage, setUsage] = (0, import_react.useState)("");
	const [splitMb, setSplitMb] = (0, import_react.useState)(100);
	const [previewDoc, setPreviewDoc] = (0, import_react.useState)(null);
	const vault = (0, import_react.useRef)(null);
	const abort = (0, import_react.useRef)(null);
	const refreshVault = (0, import_react.useCallback)(async () => {
		if (!vault.current) return;
		const [m, all] = await Promise.all([vault.current.list(), vault.current.all()]);
		setMeta(m);
		setDocs(all.map((r) => toDoc(r.id, r.conversation)));
		try {
			const est = await navigator.storage?.estimate?.();
			const persisted = await navigator.storage?.persisted?.();
			setUsage(est?.usage !== void 0 ? `${(est.usage / 1024 / 1024).toFixed(1)} MB on this device, ${persisted ? "protected from automatic cleanup" : "the browser may clear it if the disk runs low"}` : "");
		} catch {
			setUsage("");
		}
	}, []);
	(0, import_react.useEffect)(() => {
		(async () => {
			vault.current = await openVault(indexedDB);
			await refreshVault();
			const t = await findClaudeTab();
			setTabId(t?.id ?? null);
		})();
		return () => vault.current?.close();
	}, [refreshVault]);
	const saved = (0, import_react.useMemo)(() => new Map(meta.map((m) => [m.id, m])), [meta]);
	const models = (0, import_react.useMemo)(() => [...new Set(list.map((c) => c.model).filter((m) => !!m))].sort(), [list]);
	const shown = (0, import_react.useMemo)(() => {
		const q = f.q.trim().toLowerCase();
		return list.filter((c) => (!q || c.title.toLowerCase().includes(q)) && (!f.model || c.model === f.model) && (!f.after || day(c.updatedAt) >= f.after) && (!f.before || day(c.updatedAt) <= f.before));
	}, [list, f]);
	const changed = (0, import_react.useMemo)(() => list.filter((c) => needsSync(c.updatedAt, saved.get(c.id))), [list, saved]);
	const deferredQuery = (0, import_react.useDeferredValue)(query);
	const hits = (0, import_react.useMemo)(() => searchDocs(docs, deferredQuery), [docs, deferredQuery]);
	(0, import_react.useEffect)(() => {
		if (!running) return;
		const guard = (e) => {
			e.preventDefault();
			e.returnValue = "";
		};
		window.addEventListener("beforeunload", guard);
		return () => window.removeEventListener("beforeunload", guard);
	}, [running]);
	const loadList = async () => {
		setError("");
		setLoadingList(true);
		try {
			const t = await findClaudeTab();
			if (!t?.id) throw new Error("Open claude.ai in a browser tab first, then try again.");
			setTabId(t.id);
			setList(await requestFromTab(t.id, { type: "CCE_LIST" }));
			setSelected(/* @__PURE__ */ new Set());
		} catch (e) {
			setError(errMsg(e));
		} finally {
			setLoadingList(false);
		}
	};
	const flip = (set, id) => {
		const n = new Set(set);
		if (n.has(id)) n.delete(id);
		else n.add(id);
		return n;
	};
	/** Builds one ZIP, or several when the export is big, so a single ZIP never has to sit in memory. Returns the part count. */
	const download = async (convs, fmt) => {
		const { buildPackage, planParts, zipPackage } = await __vitePreload(async () => {
			const { buildPackage, planParts, zipPackage } = await import("./bulk-vhZm8idS.js");
			return {
				buildPackage,
				planParts,
				zipPackage
			};
		}, __vite__mapDeps([0,1,2,3]), import.meta.url);
		const s = await loadSettings();
		const parts = planParts(convs, fmt, DEV_SPLIT_KB ? DEV_SPLIT_KB * 1024 : splitMb * 1024 * 1024);
		for (let i = 0; i < parts.length; i++) {
			const pkg = await buildPackage(parts[i], fmt, {
				now: /* @__PURE__ */ new Date(),
				handoff: s.handoff,
				part: {
					index: i + 1,
					total: parts.length
				}
			});
			saveTextFile(document, zipPackage(pkg), `${pkg.folder}.zip`, "application/zip");
			if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 400));
		}
		return parts.length;
	};
	const run = async (mode) => {
		if (tabId === null || running) return;
		const items = list.filter((c) => selected.has(c.id)).map((c) => ({
			id: c.id,
			title: c.title
		}));
		if (!items.length) return;
		const ac = new AbortController();
		abort.current = ac;
		setRunning(true);
		setFailures([]);
		setStatus("");
		setProgress({
			done: 0,
			total: items.length,
			failed: 0
		});
		try {
			const { runBulk } = await __vitePreload(async () => {
				const { runBulk } = await import("./bulk-vhZm8idS.js");
				return { runBulk };
			}, __vite__mapDeps([0,1,2,3]), import.meta.url);
			const res = await runBulk(items, (it) => requestFromTab(tabId, {
				type: "CCE_FETCH_CONV",
				id: it.id
			}), {
				delayMs: delay,
				signal: ac.signal,
				onProgress: setProgress
			});
			const convs = res.ok.map((x) => x.value);
			if (mode === "save" || alsoSave) {
				navigator.storage?.persist?.().catch(() => false);
				for (const x of res.ok) await vault.current.put(x.value, /* @__PURE__ */ new Date(), list.find((l) => l.id === x.id)?.updatedAt);
				await refreshVault();
			}
			const zips = mode === "zip" && convs.length ? await download(convs, format) : 0;
			setFailures(res.failed);
			const parts = [`${convs.length} of ${items.length} conversations fetched`];
			if (zips) parts.push(`${zips > 1 ? `${zips} ZIPs (it was big, so it was split; allow multiple downloads if asked)` : "ZIP"} downloaded (${FORMATS.find((x) => x.id === format).label})`);
			if (mode === "save" || alsoSave) parts.push("saved to the vault");
			if (res.failed.length) parts.push(`${res.failed.length} failed`);
			if (res.cancelled) parts.push("cancelled");
			setStatus(parts.join(". ") + "." + (res.stopped ? ` ${res.stopped}` : ""));
		} catch (e) {
			setStatus(`Stopped: ${errMsg(e)}`);
		} finally {
			setRunning(false);
			abort.current = null;
		}
	};
	const exportVault = async () => {
		const convs = (await vault.current.all()).filter((r) => vaultSelected.has(r.id)).map((r) => r.conversation);
		if (!convs.length) return;
		try {
			await download(convs, format);
			setStatus(`ZIP downloaded (${convs.length} conversations from the vault).`);
		} catch (e) {
			setStatus(`Export failed: ${errMsg(e)}`);
		}
	};
	const preview = async (id) => {
		const rec = await vault.current.get(id);
		if (rec) setPreviewDoc({
			title: rec.title,
			html: renderHtml(rec.conversation)
		});
	};
	const removeFromVault = async (ids) => {
		for (const id of ids) await vault.current.delete(id);
		setVaultSelected(/* @__PURE__ */ new Set());
		await refreshVault();
		setStatus(`Deleted ${ids.length} from the vault.`);
	};
	const pct = progress && progress.total ? Math.round(progress.done / progress.total * 100) : 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "page",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "Claude Chat Exporter: Vault" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "muted",
					children: "Everything stays on this device. Bulk export reads your own conversations from claude.ai, one at a time, with a pause between requests."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					role: "tablist",
					"aria-label": "Sections",
					className: "tabs",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						role: "tab",
						"aria-selected": tab === "live",
						onClick: () => setTab("live"),
						children: "Claude.ai"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						role: "tab",
						"aria-selected": tab === "vault",
						onClick: () => setTab("vault"),
						children: [
							"Vault (",
							meta.length,
							")"
						]
					})]
				})
			] }),
			tab === "live" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				"aria-label": "Bulk export",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "bar",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								className: "primary",
								onClick: () => void loadList(),
								disabled: loadingList || running,
								children: loadingList ? "Loading…" : list.length ? "Reload conversations" : "Load conversations"
							}),
							tabId === null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "muted",
								children: "No claude.ai tab found yet. Open one, then load."
							}),
							list.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "muted",
								children: [
									list.length,
									" conversations · ",
									shown.length,
									" shown · ",
									selected.size,
									" selected"
								]
							})
						]
					}),
					error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "error",
						children: error
					}),
					list.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "filters",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Title ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									"aria-label": "Filter by title",
									value: f.q,
									onChange: (e) => setF({
										...f,
										q: e.target.value
									}),
									placeholder: "contains…"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Model ", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									"aria-label": "Filter by model",
									value: f.model,
									onChange: (e) => setF({
										...f,
										model: e.target.value
									}),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "",
										children: "All"
									}), models.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { children: m }, m))]
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Updated after ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "date",
									"aria-label": "Updated after",
									value: f.after,
									onChange: (e) => setF({
										...f,
										after: e.target.value
									})
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["before ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "date",
									"aria-label": "Updated before",
									value: f.before,
									onChange: (e) => setF({
										...f,
										before: e.target.value
									})
								})] })
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "bar",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => setSelected(new Set(shown.map((c) => c.id))),
									children: "Select all shown"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									onClick: () => setSelected(new Set(changed.map((c) => c.id))),
									title: "Not in the vault yet, or changed since you saved it",
									children: [
										"Select new & changed (",
										changed.length,
										")"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => setSelected(/* @__PURE__ */ new Set()),
									children: "Clear selection"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "tablewrap",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("caption", {
									className: "sr",
									children: "Conversations on claude.ai"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "Select"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "Title"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "Model"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "Updated"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "Vault"
									})
								] }) }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: shown.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										"aria-label": `Select ${c.title}`,
										checked: selected.has(c.id),
										onChange: () => setSelected(flip(selected, c.id))
									}) }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: c.title }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: c.model ?? "" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: day(c.updatedAt) }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: saved.has(c.id) ? needsSync(c.updatedAt, saved.get(c.id)) ? "Changed" : "Saved" : "—" })
								] }, c.id)) })
							] })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", {
							className: "export",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("legend", { children: [
									"Export the ",
									selected.size,
									" selected"
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Format ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									"aria-label": "Export format",
									value: format,
									onChange: (e) => setFormat(e.target.value),
									children: FORMATS.map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: x.id,
										children: x.label
									}, x.id))
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "muted",
									children: FORMATS.find((x) => x.id === format).hint
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Split ZIPs larger than ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									"aria-label": "Split ZIPs larger than",
									value: splitMb,
									onChange: (e) => setSplitMb(Number(e.target.value)),
									children: SPLITS.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
										value: m,
										children: [m, " MB"]
									}, m))
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Pause between requests ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									"aria-label": "Pause between requests",
									value: delay,
									onChange: (e) => setDelay(Number(e.target.value)),
									children: DELAYS.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
										value: d,
										children: [d / 1e3, " s"]
									}, d))
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "check",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: alsoSave,
										onChange: (e) => setAlsoSave(e.target.checked)
									}), " Also save to the vault"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bar",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											className: "primary",
											disabled: !selected.size || running,
											onClick: () => void run("zip"),
											children: "Export selected as ZIP"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											disabled: !selected.size || running,
											onClick: () => void run("save"),
											children: "Save selected to vault"
										}),
										running && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											onClick: () => abort.current?.abort(),
											children: "Cancel"
										})
									]
								})
							]
						})
					] }),
					progress && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "progress",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "meter",
							role: "progressbar",
							"aria-label": "Export progress",
							"aria-valuemin": 0,
							"aria-valuemax": 100,
							"aria-valuenow": pct,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { width: `${pct}%` } })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "muted",
							children: [
								progress.done,
								" of ",
								progress.total,
								progress.failed ? ` · ${progress.failed} failed` : "",
								running && progress.current ? ` · ${progress.current}` : ""
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						role: "status",
						"aria-live": "polite",
						children: status
					}),
					failures.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
						open: true,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [failures.length, " could not be fetched"] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: failures.map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: x.title }),
							": ",
							x.error
						] }, x.id)) })]
					})
				]
			}),
			tab === "vault" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				"aria-label": "Vault",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "bar",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: "grow",
							type: "search",
							"aria-label": "Search the vault",
							placeholder: "Search: words, \"exact phrase\", model:opus, from:me, after:2026-01-01, has:code",
							value: query,
							onChange: (e) => setQuery(e.target.value)
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "muted",
						children: [
							meta.length,
							" saved · ",
							hits.length,
							" match",
							hits.length === 1 ? "" : "es",
							usage ? ` · ${usage}` : ""
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "hits",
						children: hits.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: "hit",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "check",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										"aria-label": `Select ${h.title}`,
										checked: vaultSelected.has(h.id),
										onChange: () => setVaultSelected(flip(vaultSelected, h.id))
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: h.titleParts.map((p, i) => p.match ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("mark", { children: p.text }, i) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: p.text }, i)) })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "muted",
									children: [
										day(h.updatedAt),
										h.model ? ` · ${h.model}` : "",
										" · ",
										h.messageCount,
										" messages"
									]
								}),
								h.snippets.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "snip",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [s.role === "user" ? "You" : "Claude", ":"] }),
										" ",
										s.parts.map((p, i) => p.match ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("mark", { children: p.text }, i) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: p.text }, i))
									]
								}, s.messageIndex)),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bar",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => void preview(h.id),
										children: "Preview"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => void removeFromVault([h.id]),
										children: "Delete"
									})]
								})
							]
						}, h.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", {
						className: "export",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("legend", { children: [
								"With the ",
								vaultSelected.size,
								" selected"
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: ["Format ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								"aria-label": "Vault export format",
								value: format,
								onChange: (e) => setFormat(e.target.value),
								children: FORMATS.map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: x.id,
									children: x.label
								}, x.id))
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "bar",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										className: "primary",
										disabled: !vaultSelected.size,
										onClick: () => void exportVault(),
										children: "Export selected as ZIP"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										disabled: !hits.length,
										onClick: () => setVaultSelected(new Set(hits.map((h) => h.id))),
										children: "Select all results"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										disabled: !vaultSelected.size,
										onClick: () => void removeFromVault([...vaultSelected]),
										children: "Delete selected"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										disabled: !meta.length,
										onClick: () => {
											if (confirmClear) {
												vault.current.clear().then(refreshVault);
												setConfirmClear(false);
												setStatus("Vault cleared.");
											} else setConfirmClear(true);
										},
										children: confirmClear ? "Click again to erase everything" : "Clear vault"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						role: "status",
						"aria-live": "polite",
						children: status
					}),
					previewDoc && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						"aria-label": "Preview",
						className: "preview",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "bar",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: ["Preview: ", previewDoc.title] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => setPreviewDoc(null),
								children: "Close preview"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
							title: "Conversation preview",
							sandbox: "",
							srcDoc: previewDoc.html
						})]
					})
				]
			})
		]
	});
}
// src/popup/vault.tsx
(0, import_client.createRoot)(document.getElementById("root")).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(VaultApp, {}));
