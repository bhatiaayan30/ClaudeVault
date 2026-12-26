import { n as __toESM } from "./rolldown-runtime-C78Zp_UF.js";
import { n as require_browser_polyfill } from "./preload-helper-4ijsTzal.js";
import { t as PRINT_KEY } from "./export-CQJqbR0F.js";
// src/popup/print.ts
var import_browser_polyfill = /* @__PURE__ */ __toESM(require_browser_polyfill(), 1);
/** Receives the generated HTML (our own escaped output), prints it, and forgets it. */
(async () => {
	const area = import_browser_polyfill.default.storage.session ?? import_browser_polyfill.default.storage.local;
	const got = await area.get(PRINT_KEY);
	await area.remove(PRINT_KEY);
	const html = got[PRINT_KEY];
	if (typeof html !== "string") {
		document.body.textContent = "Nothing to print. Open the extension on a Claude chat and choose PDF again.";
		return;
	}
	document.open();
	document.write(html);
	document.close();
	setTimeout(() => window.print(), 300);
})();
