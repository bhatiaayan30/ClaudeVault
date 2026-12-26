const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./docx-CJPlgau5.js","./preload-helper-4ijsTzal.js","./rolldown-runtime-C78Zp_UF.js"])))=>i.map(i=>d[i]);
import { n as __toESM } from "./rolldown-runtime-C78Zp_UF.js";
import { h as renderFilename, i as EXPORTERS, m as DEFAULT_FILENAME_TEMPLATE, n as require_browser_polyfill, t as __vitePreload } from "./preload-helper-4ijsTzal.js";
// ../shared/src/entitlements.ts
var FEATURE_TIERS = {
	"export.markdown": "free",
	"export.context": "free",
	"limits.tracker": "free",
	"export.json": "free",
	"export.txt": "free",
	"export.html": "free",
	"export.pdf": "free",
	"export.docx": "free",
	"export.csv": "free",
	"bulk.export": "free",
	vault: "free",
	"integrations.notion": "free",
	"integrations.rag": "free",
	templates: "pro",
	redaction: "pro",
	encryption: "pro",
	"backup.schedule": "pro",
	"ai.summaries": "pro",
	"ai.semantic-search": "pro",
	"integrations.obsidian": "free",
	"graph.view": "pro"
};
/**
* Default provider: everyone is on the free tier. A future provider can verify an offline
* signed key with WebCrypto (keeps the extension local-first) or call a licensing server.
*/
var freeLicenseProvider = { async getLicense() {
	return {
		tier: "free",
		source: "default"
	};
} };
function isAllowed(feature, license, now = /* @__PURE__ */ new Date()) {
	if (FEATURE_TIERS[feature] === "free") return true;
	if (license.tier !== "pro") return false;
	return !license.expiresAt || new Date(license.expiresAt) > now;
}
var FeatureLockedError = class extends Error {
	feature;
	constructor(feature) {
		super(`"${feature}" requires a Pro license.`);
		this.feature = feature;
		this.name = "FeatureLockedError";
	}
};
function assertAllowed(feature, license, now) {
	if (!isAllowed(feature, license, now)) throw new FeatureLockedError(feature);
}
// src/lib/export.ts
var import_browser_polyfill = /* @__PURE__ */ __toESM(require_browser_polyfill(), 1);
var PRINT_KEY = "cce.print";
/** Render one format. DOCX loads its (large) library only when you pick it. */
async function renderExport(format, c, opts) {
	const ex = EXPORTERS.find((e) => e.id === format);
	if (!ex?.implemented) throw new Error(`${format} is not available yet.`);
	assertAllowed(ex.feature, await freeLicenseProvider.getLicense());
	const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, c, ex.extension, ex.suffix);
	if (format === "docx") {
		const { renderDocx } = await __vitePreload(async () => {
			const { renderDocx } = await import("./docx-CJPlgau5.js");
			return { renderDocx };
		}, __vite__mapDeps([0,1,2]), import.meta.url);
		return {
			data: await renderDocx(c),
			name,
			mime: ex.mime,
			copyable: false
		};
	}
	if (!ex.render) throw new Error(`${ex.label} cannot be rendered here.`);
	return {
		data: ex.render(c, opts),
		name,
		mime: ex.mime,
		copyable: ex.target !== "print"
	};
}
/** PDF: hand the styled HTML to the print page (kept in memory only, never persisted) and let the browser save it as PDF. */
async function openPrintView(html) {
	await (import_browser_polyfill.default.storage.session ?? import_browser_polyfill.default.storage.local).set({ [PRINT_KEY]: html });
	await import_browser_polyfill.default.tabs.create({ url: import_browser_polyfill.default.runtime.getURL("print.html") });
}
export { assertAllowed as a, FeatureLockedError as i, openPrintView as n, freeLicenseProvider as o, renderExport as r, PRINT_KEY as t };
