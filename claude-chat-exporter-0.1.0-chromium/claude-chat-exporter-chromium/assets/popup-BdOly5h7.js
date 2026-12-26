import { n as __toESM } from "./rolldown-runtime-C78Zp_UF.js";
import { a as renderHtml, i as EXPORTERS, n as require_browser_polyfill, r as summarizeChecks } from "./preload-helper-4ijsTzal.js";
import { a as DEFAULT_SETTINGS, c as isClaudeUrl, d as saveTextFile, f as computeSnapshot, g as require_react, h as require_client, i as saveSettings, l as requestFromTab, n as loadSettings, p as emptyStore, r as loadStore, t as require_jsx_runtime, u as targetTab } from "./jsx-runtime-Bw9-pZJw.js";
import { a as assertAllowed, i as FeatureLockedError, n as openPrintView, o as freeLicenseProvider, r as renderExport } from "./export-CQJqbR0F.js";
// ../shared/src/limits/format.ts
/** "2d 4h", "1h 05m", "12m", "less than a minute". */
function formatDuration(ms) {
	if (ms < 6e4) return "less than a minute";
	const totalMin = Math.floor(ms / 6e4);
	const d = Math.floor(totalMin / 1440);
	const h = Math.floor(totalMin % 1440 / 60);
	const m = totalMin % 60;
	if (d > 0) return `${d}d ${h}h`;
	if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
	return `${m}m`;
}
// src/popup/FuelGauge.tsx
var import_react = require_react();
var import_client = require_client();
var import_browser_polyfill = /* @__PURE__ */ __toESM(require_browser_polyfill(), 1);
var import_jsx_runtime = require_jsx_runtime();
var LABEL$1 = {
	"5h": "5-Hour Limit",
	"7d": "Weekly Limit"
};
function sourceNote(s) {
	if (s.state === "nodata") return "Send a message in Claude, or press Refresh.";
	if (s.state === "idle") return "Window has reset. A new one starts with your next message.";
	if (s.state === "estimate") return `Estimate only: ${s.messages} message${s.messages === 1 ? "" : "s"} sent from this browser.`;
	const age = s.ageMs === null ? "" : s.ageMs < 9e4 ? "just now" : `${formatDuration(s.ageMs)} ago`;
	return `From ${s.source === "dom-banner" ? "a Claude banner" : s.source === "http-429" ? "a Claude limit error" : "Claude"}${age ? `, updated ${age}` : ""}.`;
}
function Row({ id, s }) {
	const pct = s.percent;
	const tone = s.status === "exceeded" || (pct ?? 0) >= 100 ? "danger" : s.status === "warning" || (pct ?? 0) >= 80 ? "warn" : "ok";
	const value = pct !== null ? `${pct}% used` : s.state === "nodata" ? "No data yet" : "Usage unknown";
	const resets = s.resetsInMs !== null ? `Resets in ${formatDuration(Math.max(s.resetsInMs, 0))}${s.state === "estimate" ? " (est.)" : ""}` : "";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "gauge-row",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "gauge-head",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "gauge-label",
					children: LABEL$1[id]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "gauge-value",
					children: [value, tone === "danger" && pct !== null ? " · limit reached" : ""]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "bar",
				role: "progressbar",
				"aria-label": `${LABEL$1[id]} used`,
				"aria-valuemin": 0,
				"aria-valuemax": 100,
				"aria-valuenow": pct ?? void 0,
				"aria-valuetext": `${value}${resets ? `, ${resets}` : ""}`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: `fill ${tone}`,
					style: { width: `${pct ?? 0}%` }
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "gauge-sub",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: resets }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "muted",
					children: sourceNote(s)
				})]
			})
		]
	});
}
function FuelGauge(props) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "gauge",
		"aria-label": "Usage limits",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "head",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Usage limits" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				className: "link",
				onClick: props.onRefresh,
				disabled: !props.canRefresh || props.refreshing || !props.enabled,
				title: props.canRefresh ? "Read your current usage from claude.ai" : "Open claude.ai to refresh",
				children: props.refreshing ? "Refreshing…" : "Refresh"
			})]
		}), props.enabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, {
			id: "5h",
			s: props.windows["5h"]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, {
			id: "7d",
			s: props.windows["7d"]
		})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "muted",
			children: "Usage tracking is off. Turn it on under Settings."
		})]
	});
}
// src/popup/SelfTest.tsx
var LABEL = {
	pass: "Pass",
	warn: "Warn",
	fail: "Fail",
	skip: "Skip"
};
/** Contract Guard: checks the live Claude site against what this tool expects, and produces a report with no message text. */
function SelfTest({ tabId, notify }) {
	const [report, setReport] = (0, import_react.useState)(null);
	const [running, setRunning] = (0, import_react.useState)(false);
	const run = async () => {
		if (tabId === null) return;
		setRunning(true);
		const checks = [];
		let shapes = {};
		try {
			const granted = await import_browser_polyfill.default.permissions.contains({ origins: ["https://claude.ai/*"] });
			checks.push({
				id: "permission",
				label: "Access to claude.ai granted",
				status: granted ? "pass" : "fail",
				detail: granted ? "Granted." : "Not granted. In Firefox open about:addons, choose this extension, and allow claude.ai under Permissions."
			});
		} catch {
			checks.push({
				id: "permission",
				label: "Access to claude.ai granted",
				status: "skip",
				detail: "This browser does not report permissions."
			});
		}
		try {
			const r = await requestFromTab(tabId, { type: "CCE_SELFTEST" });
			checks.push(...r.checks);
			shapes = r.shapes;
		} catch (e) {
			checks.push({
				id: "content-script",
				label: "Extension running in the tab",
				status: "fail",
				detail: `${e instanceof Error ? e.message : String(e)} Reload the claude.ai tab and try again.`
			});
		}
		setReport({
			tool: "claude-chat-exporter",
			version: import_browser_polyfill.default.runtime.getManifest().version,
			at: (/* @__PURE__ */ new Date()).toISOString(),
			userAgent: navigator.userAgent,
			summary: summarizeChecks(checks),
			checks,
			shapes
		});
		setRunning(false);
	};
	const copy = async () => {
		if (!report) return;
		try {
			await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
			notify("Self-test report copied (no message text in it)");
		} catch (e) {
			notify(`Could not copy: ${e instanceof Error ? e.message : String(e)}`);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "selftest",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "actions",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					className: "secondary",
					onClick: () => void run(),
					disabled: tabId === null || running,
					children: running ? "Testing…" : "Run self-test"
				}), report && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					className: "secondary",
					onClick: () => void copy(),
					children: "Copy report"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "muted small",
				children: "Checks your live Claude session against what this tool expects. The report has structure only, never message text."
			}),
			report && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				role: "status",
				className: "small",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [report.summary.pass, " passed"] }),
					report.summary.warn > 0 && `, ${report.summary.warn} to review`,
					report.summary.fail > 0 && `, ${report.summary.fail} failed`,
					report.summary.skip > 0 && `, ${report.summary.skip} skipped`
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "checks",
				children: report.checks.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `badge ${c.status}`,
					children: LABEL[c.status]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [c.label, "."] }),
					" ",
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "muted",
						children: c.detail
					})
				] })] }, c.id))
			})] })
		]
	});
}
// src/popup/useLimits.ts
/** Live gauge data: reads the stored readings, follows changes from open claude.ai tabs, and re-ticks for the countdown. */
function useLimitSnapshot() {
	const [store, setStore] = (0, import_react.useState)(emptyStore());
	const [loaded, setLoaded] = (0, import_react.useState)(false);
	const [now, setNow] = (0, import_react.useState)(() => Date.now());
	(0, import_react.useEffect)(() => {
		loadStore().then((s) => {
			setStore(s);
			setLoaded(true);
		});
		const onChange = (changes, area) => {
			if (area === "local" && changes["cce.limits.v1"]) loadStore().then(setStore);
		};
		import_browser_polyfill.default.storage.onChanged.addListener(onChange);
		const tick = window.setInterval(() => setNow(Date.now()), 15e3);
		return () => {
			import_browser_polyfill.default.storage.onChanged.removeListener(onChange);
			window.clearInterval(tick);
		};
	}, []);
	return {
		snapshot: computeSnapshot(store, now),
		store,
		loaded
	};
}
// src/popup/App.tsx
var errMsg = (e) => e instanceof Error ? e.message : String(e);
var kTokens = (n) => n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n);
function App() {
	const [view, setView] = (0, import_react.useState)({ kind: "loading" });
	const [format, setFormat] = (0, import_react.useState)("md");
	const [settings, setSettings] = (0, import_react.useState)(DEFAULT_SETTINGS);
	const [refreshing, setRefreshing] = (0, import_react.useState)(false);
	const [tabId, setTabId] = (0, import_react.useState)(null);
	const [toast, setToast] = (0, import_react.useState)("");
	const timer = (0, import_react.useRef)(void 0);
	const { snapshot } = useLimitSnapshot();
	const notify = (0, import_react.useCallback)((msg) => {
		setToast(msg);
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(() => setToast(""), 4e3);
	}, []);
	const refreshUsage = (0, import_react.useCallback)(async (tab, quiet = false) => {
		setRefreshing(true);
		try {
			const r = await requestFromTab(tab, { type: "CCE_FETCH_USAGE" });
			if (!quiet && !r.updated) notify("Claude did not report usage for this account yet. Send a message and it will appear.");
		} catch (e) {
			if (!quiet) notify(`Could not refresh usage: ${errMsg(e)}`);
		} finally {
			setRefreshing(false);
		}
	}, [notify]);
	const fetchView = (0, import_react.useCallback)(async () => {
		try {
			const tab = await targetTab();
			if (!tab?.id || !isClaudeUrl(tab.url)) {
				setTabId(null);
				return setView({ kind: "wrong-site" });
			}
			setTabId(tab.id);
			refreshUsage(tab.id, true);
			const result = await requestFromTab(tab.id, { type: "CCE_LOAD" });
			setView({
				kind: "ready",
				tabId: tab.id,
				result
			});
		} catch (e) {
			setView({
				kind: "error",
				message: errMsg(e)
			});
		}
	}, [refreshUsage]);
	const load = (0, import_react.useCallback)(() => {
		setView({ kind: "loading" });
		fetchView();
	}, [fetchView]);
	(0, import_react.useEffect)(() => {
		loadSettings().then(setSettings);
		fetchView();
	}, [fetchView]);
	const ready = view.kind === "ready" ? view : null;
	const hasMessages = !!ready && ready.result.conversation.messages.length > 0;
	const exporter = EXPORTERS.find((e) => e.id === format);
	const copyable = exporter.target !== "print" && format !== "docx";
	const run = async (action, fmt = format) => {
		if (!ready) return;
		const c = ready.result.conversation;
		try {
			const ex = EXPORTERS.find((e) => e.id === fmt);
			if (ex.target === "print") {
				assertAllowed(ex.feature, await freeLicenseProvider.getLicense());
				await openPrintView(renderHtml(c));
				return notify("Print view opened. Choose \"Save as PDF\" as the printer.");
			}
			const out = await renderExport(fmt, c, { handoff: settings.handoff });
			if (action === "copy" && typeof out.data === "string") {
				await navigator.clipboard.writeText(out.data);
				notify(fmt === "context" ? "Copied. Paste it into ChatGPT, Gemini or another Claude chat." : "Copied to clipboard");
			} else {
				saveTextFile(document, out.data, out.name, out.mime);
				notify(`Saved ${out.name}`);
			}
		} catch (e) {
			notify(e instanceof FeatureLockedError ? "This format needs a Pro license." : errMsg(e));
		}
	};
	const copyText = async (text, done) => {
		try {
			await navigator.clipboard.writeText(text);
			notify(done);
		} catch (e) {
			notify(`Could not copy: ${errMsg(e)}`);
		}
	};
	const setting = (key) => (e) => {
		const checked = e.target.checked;
		setSettings((s) => ({
			...s,
			[key]: checked
		}));
		saveSettings({ [key]: checked });
	};
	const diag = ready?.result.diagnostics;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "app",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "head",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "Claude Chat Exporter" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					className: "link",
					onClick: load,
					disabled: view.kind === "loading",
					children: "Reload chat"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FuelGauge, {
				windows: snapshot.windows,
				enabled: settings.limitTracking,
				refreshing,
				canRefresh: tabId !== null,
				onRefresh: () => tabId !== null && void refreshUsage(tabId)
			}),
			view.kind === "loading" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "muted",
				children: "Reading this chat…"
			}),
			view.kind === "wrong-site" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "empty",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Open a Claude conversation" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "muted",
					children: "Go to a chat on claude.ai, then click this icon again to export it."
				})]
			}),
			view.kind === "error" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "empty",
				role: "alert",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Could not read this page" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "muted",
					children: view.message
				})]
			}),
			ready && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					"aria-label": "Current chat",
					className: "chat",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "title",
						children: ready.result.conversation.title
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "muted",
						children: [
							diag.messageCount,
							" messages · ~",
							kTokens(diag.tokenEstimate),
							" tokens",
							ready.result.conversation.model ? ` · ${ready.result.conversation.model}` : "",
							diag.source !== "api" ? " · from page" : ""
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					"aria-label": "Export",
					className: "export",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							role: "radiogroup",
							"aria-label": "Export format",
							className: "chips",
							children: EXPORTERS.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								role: "radio",
								"aria-checked": format === e.id,
								className: "chip",
								disabled: !e.implemented,
								onClick: () => setFormat(e.id),
								children: e.label
							}, e.id))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "actions",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								className: "primary",
								onClick: () => void run("download"),
								disabled: !hasMessages,
								children: exporter.target === "print" ? "Open print view" : `Download ${exporter.label}`
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								className: "secondary",
								onClick: () => void run("copy"),
								disabled: !hasMessages || !copyable,
								children: "Copy"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							className: "secondary wide",
							onClick: () => void import_browser_polyfill.default.tabs.create({ url: import_browser_polyfill.default.runtime.getURL("vault.html") }),
							children: "Vault: bulk export, search & Obsidian / Notion / RAG"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							className: "handoff",
							onClick: () => void run("copy", "context"),
							disabled: !hasMessages,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Copy for context" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "muted",
								children: [
									"Paste into ChatGPT, Gemini or another Claude chat · ~",
									kTokens(diag.tokenEstimate),
									" tokens"
								]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
					className: "diag",
					open: diag.warnings.length > 0,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: ["Diagnostics", diag.warnings.length > 0 && ` (${diag.warnings.length} warning${diag.warnings.length > 1 ? "s" : ""})`] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "Source" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: diag.source === "api" ? "Claude API (full history)" : diag.source === "dom-fallback" ? "Page (API failed)" : "Page" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "Reader" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [diag.parserId ?? "none", diag.parserVersion ? ` @ ${diag.parserVersion}` : ""] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "Messages" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
								diag.userCount,
								" yours, ",
								diag.assistantCount,
								" Claude"
							] })
						] }),
						diag.warnings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "warnings",
							children: diag.warnings.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: w }, w))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "actions",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								className: "secondary",
								onClick: () => void copyText(JSON.stringify(diag, null, 2), "Diagnostics copied"),
								children: "Copy diagnostics"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								className: "secondary",
								onClick: () => void requestFromTab(ready.tabId, { type: "CCE_SKELETON" }).then((t) => copyText(t, "Page structure copied (no message text)")).catch((e) => notify(errMsg(e))),
								children: "Copy page structure"
							})]
						})
					]
				})
			] }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
				className: "diag",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "Self-test" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelfTest, {
					tabId,
					notify
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
				className: "diag",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "Settings" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "check",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: settings.limitTracking,
							onChange: setting("limitTracking")
						}), " Track usage limits (reads Claude's own limit data)"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "check",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: settings.floatingButton,
							onChange: setting("floatingButton")
						}), " Show an \"Export MD\" button on claude.ai"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "check",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: settings.handoff,
							onChange: setting("handoff")
						}), " Add handoff instructions to \"Copy for context\""]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "check",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: settings.includeThinking,
							onChange: setting("includeThinking")
						}), " Include Claude's thinking in exports"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "muted",
						children: "Everything stays on this device. Reload the chat after changing options that affect exports."
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "toast",
				role: "status",
				"aria-live": "polite",
				children: toast
			})
		]
	});
}
// src/popup/main.tsx
(0, import_client.createRoot)(document.getElementById("root")).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(App, {}));
