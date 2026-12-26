(function() {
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
	[
		"You are taking over a conversation that started in a different AI chat. The full transcript follows below.",
		"",
		"1. Read all of it and absorb the context.",
		"2. Work out the current state: what has been built or decided, the constraints, and anything still open.",
		"3. Do not redo or re-explain steps that were already solved.",
		"4. Reply with a short summary of that state and what you understand should happen next, then continue from the last turn when I send my next message."
	].join("\n");
	new Set("a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further get gets got had hadn't has hasn't have haven't having he her here hers herself him himself his how i if in into is isn't it it's its itself just let's like make me more most my myself no nor not now of off on once only or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that that's the their theirs them themselves then there these they this those through to too under until up us use used using very want was wasn't we were weren't what when where which while who whom why will with won't would wouldn't you your yours yourself yourselves yes please thanks thank sure okay ok well need needs one two new here's there's let know see way think file code claude human assistant".split(/\s+/));
	// ../shared/src/limits/signals.ts
	var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
	/** Unix seconds, unix milliseconds or an ISO string -> epoch milliseconds. */
	function toEpochMs(v) {
		if (typeof v === "number" && Number.isFinite(v) && v > 0) return v > 1e12 ? v : v * 1e3;
		if (typeof v === "string" && v) {
			const n = Date.parse(v);
			if (Number.isFinite(n)) return n;
		}
	}
	function toStatus(v) {
		const s = typeof v === "string" ? v.toLowerCase() : "";
		if (s.includes("exceed") || s.includes("exhaust") || s.includes("limited") || s === "rejected") return "exceeded";
		if (s.includes("approach") || s.includes("warn")) return "warning";
		return "ok";
	}
	var frac = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, 1) : void 0;
	/** A reset more than ~5h away can only belong to the weekly window. */
	function inferWindow(resetsAt, now) {
		return resetsAt !== void 0 && resetsAt - now > 186e5 ? "7d" : "5h";
	}
	/**
	* Readings from a `message_limit` object (SSE event or limit error payload):
	*   { type, resetsAt?, windows: { "5h": { status, resets_at, utilization }, "7d": {...} } }
	* Without a `windows` map, falls back to the top-level status + reset time.
	*/
	function readingsFromMessageLimit(ml, now) {
		if (!isObj(ml)) return [];
		const out = [];
		if (isObj(ml.windows)) for (const id of ["5h", "7d"]) {
			const w = ml.windows[id];
			if (!isObj(w)) continue;
			out.push({
				window: id,
				status: toStatus(w.status),
				utilization: frac(w.utilization),
				resetsAt: toEpochMs(w.resets_at ?? w.resetsAt)
			});
		}
		if (!out.length) {
			const resetsAt = toEpochMs(ml.resetsAt ?? ml.resets_at);
			const status = toStatus(ml.type ?? ml.status);
			if (resetsAt !== void 0 || status !== "ok") out.push({
				window: inferWindow(resetsAt, now),
				status,
				resetsAt,
				utilization: status === "exceeded" ? 1 : void 0
			});
		}
		return out;
	}
	/** Incremental scanner for the classic `text/event-stream` completion response. */
	var SseLimitScanner = class SseLimitScanner {
		buf = "";
		total = 0;
		decoder = new TextDecoder();
		static MAX_BYTES = 8388608;
		static MAX_LINE = 1048576;
		push(chunk, now) {
			this.total += chunk.length;
			if (this.total > SseLimitScanner.MAX_BYTES) return [];
			this.buf += this.decoder.decode(chunk, { stream: true });
			const lines = this.buf.split("\n");
			this.buf = lines.pop() ?? "";
			if (this.buf.length > SseLimitScanner.MAX_LINE) this.buf = "";
			const out = [];
			for (const raw of lines) {
				const line = raw.trim();
				if (!line.startsWith("data:") || !line.includes("\"message_limit\"")) continue;
				try {
					const ev = JSON.parse(line.slice(5));
					if (ev.type !== "message_limit") continue;
					const readings = readingsFromMessageLimit(ev.message_limit, now);
					if (readings.length) out.push({
						source: "sse",
						readings
					});
				} catch {}
			}
			return out;
		}
	};
	/**
	* `GET /api/organizations/{org}/usage`: { five_hour: { utilization: 0..100, resets_at: ISO }, seven_day: {...}, ... }.
	* Free accounts return nulls everywhere, which yields no signal.
	*/
	function parseUsageEndpoint(json) {
		if (!isObj(json)) return null;
		const readings = [];
		for (const [key, window] of [["five_hour", "5h"], ["seven_day", "7d"]]) {
			const w = json[key];
			if (!isObj(w)) continue;
			const pct = typeof w.utilization === "number" && Number.isFinite(w.utilization) ? w.utilization : void 0;
			const resetsAt = toEpochMs(w.resets_at);
			if (pct === void 0 && resetsAt === void 0) continue;
			const utilization = pct === void 0 ? void 0 : Math.min(Math.max(pct / 100, 0), 1);
			readings.push({
				window,
				utilization,
				resetsAt,
				status: utilization !== void 0 && utilization >= 1 ? "exceeded" : "ok"
			});
		}
		return readings.length ? {
			source: "usage-endpoint",
			readings
		} : null;
	}
	/** Find a limit-looking object inside an error body, including JSON-in-a-string messages. */
	function findLimitObject(v, depth = 0) {
		if (depth > 4) return null;
		if (typeof v === "string") {
			const t = v.trim();
			if (!t.startsWith("{")) return null;
			try {
				return findLimitObject(JSON.parse(t), depth + 1);
			} catch {
				return null;
			}
		}
		if (!isObj(v)) return null;
		if ("windows" in v || "resetsAt" in v || "resets_at" in v || v.type === "exceeded_limit") return v;
		for (const child of Object.values(v)) {
			const hit = findLimitObject(child, depth + 1);
			if (hit) return hit;
		}
		return null;
	}
	/**
	* Body of an HTTP 429 from claude.ai. Only counted as a usage limit when the body actually carries
	* limit data; a bare burst-rate 429 is ignored so it cannot fake a "limit reached".
	*/
	function parseLimitErrorBody(text, now) {
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch {
			return null;
		}
		const obj = findLimitObject(parsed);
		if (!obj) return null;
		let readings = readingsFromMessageLimit(obj, now);
		if (!readings.length) return null;
		if (!readings.some((r) => r.status === "exceeded")) {
			const soonest = [...readings].sort((a, b) => (a.resetsAt ?? 1e400) - (b.resetsAt ?? 1e400))[0];
			readings = readings.map((r) => r === soonest ? {
				...r,
				status: "exceeded",
				utilization: 1
			} : r);
		}
		return {
			source: "http-429",
			readings
		};
	}
	/**
	* Rate-limit response headers, when a response carries them. Names follow Claude's API / Claude Code:
	*   anthropic-ratelimit-unified-{5h,7d}-{utilization (0..1), reset (unix s), status (allowed | allowed_warning | exhausted ...)}
	* claude.ai's own responses may not include them; absent headers simply produce no signal.
	*/
	function parseLimitHeaders(get, _now) {
		const readings = [];
		for (const window of ["5h", "7d"]) {
			const util = get(`anthropic-ratelimit-unified-${window}-utilization`);
			const reset = get(`anthropic-ratelimit-unified-${window}-reset`);
			const status = get(`anthropic-ratelimit-unified-${window}-status`);
			if (util === null && reset === null && status === null) continue;
			const u = util === null || util.trim() === "" ? NaN : Number(util);
			const r = reset === null ? void 0 : toEpochMs(Number.isFinite(Number(reset)) ? Number(reset) : reset);
			const utilization = Number.isFinite(u) && u >= 0 ? Math.min(u > 1 ? u / 100 : u, 1) : void 0;
			const st = toStatus(status);
			readings.push({
				window,
				utilization: st === "exceeded" ? 1 : utilization,
				resetsAt: r,
				status: st
			});
		}
		return readings.length ? {
			source: "http-headers",
			readings
		} : null;
	}
	/**
	* Fill in a missing reset time on an "exceeded" reading from a Retry-After header (seconds or an HTTP date).
	* A wait of more than ~5 hours can only be the weekly window.
	*/
	function withRetryAfter(signal, retryAfter, now) {
		if (!retryAfter) return signal;
		const secs = Number(retryAfter);
		const at = Number.isFinite(secs) ? now + secs * 1e3 : Date.parse(retryAfter);
		if (!Number.isFinite(at) || at <= now || at - now > 6912e5) return signal;
		return {
			...signal,
			readings: signal.readings.map((r) => r.status === "exceeded" && r.resetsAt === void 0 ? {
				...r,
				resetsAt: at,
				window: at - now > 186e5 ? "7d" : r.window
			} : r)
		};
	}
	// ../shared/src/limits/connect.ts
	/**
	* Reader for claude.ai's newer transport: Connect-protocol frames carrying protobuf, on
	* `.../ConversationService/StreamTimeline` (content-type application/connect+proto).
	*
	* Frame = 1 flag byte + 4-byte big-endian length + payload. Flag 0x01 = compressed (the reply),
	* 0x02 = end-of-stream. Limits arrive in a small uncompressed frame. The API is `v1alpha` and field
	* numbers may change, so we never rely on them: a "window" is any message holding the 2-byte string
	* "5h" or "7d", and inside it we take the first double in 0..1.5 (utilization) and the first varint that
	* looks like a near-term unix time (reset). A missing double next to a valid reset means 0% (proto3
	* omits zero values). This mirrors the approach documented by the Claude Monitor project.
	*/
	var MAX_FRAME = 4194304;
	var MAX_PLAIN = 262144;
	var MAX_STREAM = 8388608;
	var MAX_DEPTH = 6;
	var RESET_AHEAD_S = 691200;
	function varint(b, pos, end) {
		let result = 0;
		let mul = 1;
		for (let i = 0; i < 10; i++) {
			if (pos >= end) return null;
			const byte = b[pos++];
			result += (byte & 127) * mul;
			if (!(byte & 128)) return [result, pos];
			mul *= 128;
		}
		return null;
	}
	/** Split bytes into protobuf fields without a schema. Returns null if the bytes are not valid protobuf. */
	function readFields(b, start, end) {
		const out = [];
		let pos = start;
		while (pos < end) {
			const tag = varint(b, pos, end);
			if (!tag) return null;
			pos = tag[1];
			const num = Math.floor(tag[0] / 8);
			const wire = tag[0] % 8;
			if (num === 0) return null;
			if (wire === 0) {
				const v = varint(b, pos, end);
				if (!v) return null;
				out.push({
					num,
					wire,
					start: pos,
					end: v[1],
					value: v[0]
				});
				pos = v[1];
			} else if (wire === 1) {
				if (pos + 8 > end) return null;
				out.push({
					num,
					wire,
					start: pos,
					end: pos + 8,
					value: 0
				});
				pos += 8;
			} else if (wire === 2) {
				const len = varint(b, pos, end);
				if (!len) return null;
				const s = len[1];
				if (s + len[0] > end) return null;
				out.push({
					num,
					wire,
					start: s,
					end: s + len[0],
					value: len[0]
				});
				pos = s + len[0];
			} else if (wire === 5) {
				if (pos + 4 > end) return null;
				out.push({
					num,
					wire,
					start: pos,
					end: pos + 4,
					value: 0
				});
				pos += 4;
			} else return null;
		}
		return out;
	}
	function collect(b, fields, depth, hit, nowS) {
		for (const f of fields) if (f.wire === 1 && hit.utilization === null) {
			const v = new DataView(b.buffer, b.byteOffset + f.start, 8).getFloat64(0, true);
			if (Number.isFinite(v) && v >= 0 && v <= 1.5) hit.utilization = v;
		} else if (f.wire === 0 && hit.resetsAt === null) {
			if (f.value > nowS - 3600 && f.value < nowS + RESET_AHEAD_S) hit.resetsAt = f.value;
		} else if (f.wire === 2 && depth < MAX_DEPTH) {
			const sub = readFields(b, f.start, f.end);
			if (sub) collect(b, sub, depth + 1, hit, nowS);
		}
	}
	function labelOf(b, f) {
		if (f.wire !== 2 || f.end - f.start !== 2) return null;
		if (b[f.start] === 53 && b[f.start + 1] === 104) return "5h";
		if (b[f.start] === 55 && b[f.start + 1] === 100) return "7d";
		return null;
	}
	function visit(b, fields, depth, nowS, out) {
		const label = fields.map((f) => ({
			f,
			id: labelOf(b, f)
		})).find((x) => x.id);
		if (label?.id && !out.has(label.id)) {
			const hit = {
				utilization: null,
				resetsAt: null
			};
			collect(b, fields, 0, hit, nowS);
			out.set(label.id, hit);
		}
		if (depth >= MAX_DEPTH) return;
		for (const f of fields) {
			if (f.wire !== 2 || f === label?.f) continue;
			const sub = readFields(b, f.start, f.end);
			if (sub) visit(b, sub, depth + 1, nowS, out);
		}
	}
	function mayContainWindow(b) {
		for (let i = 0; i + 2 < b.length; i++) if (b[i] === 2 && (b[i + 1] === 53 && b[i + 2] === 104 || b[i + 1] === 55 && b[i + 2] === 100)) return true;
		return false;
	}
	/** Parse one plain (uncompressed) Connect payload into window readings. `nowMs` anchors the plausibility check. */
	function parseLimitsFrame(payload, nowMs) {
		if (!mayContainWindow(payload)) return [];
		const top = readFields(payload, 0, payload.length);
		if (!top) return [];
		const found = /* @__PURE__ */ new Map();
		visit(payload, top, 0, Math.floor(nowMs / 1e3), found);
		const out = [];
		for (const [window, hit] of found) {
			if (hit.utilization === null && hit.resetsAt === null) continue;
			const utilization = hit.utilization ?? 0;
			out.push({
				window,
				utilization: Math.min(utilization, 1),
				resetsAt: hit.resetsAt === null ? void 0 : hit.resetsAt * 1e3,
				status: utilization >= 1 ? "exceeded" : "ok"
			});
		}
		return out;
	}
	function fnv1a(b) {
		let h = 0x811c9dc5;
		for (const x of b) {
			h ^= x;
			h = Math.imul(h, 16777619) >>> 0;
		}
		return h.toString(16);
	}
	/** Incremental scanner: feed it response chunks as they arrive. Compressed frames are skipped by length, never decoded. */
	var ConnectLimitScanner = class {
		head = /* @__PURE__ */ new Uint8Array(5);
		headLen = 0;
		skip = 0;
		frame = null;
		fill = 0;
		total = 0;
		dead = false;
		sawReply = false;
		seen = /* @__PURE__ */ new Set();
		push(chunk, nowMs) {
			this.total += chunk.length;
			if (this.dead || this.total > MAX_STREAM) return [];
			const out = [];
			let i = 0;
			while (i < chunk.length) {
				if (this.skip > 0) {
					const n = Math.min(this.skip, chunk.length - i);
					this.skip -= n;
					i += n;
					continue;
				}
				if (this.frame) {
					const n = Math.min(this.frame.length - this.fill, chunk.length - i);
					this.frame.set(chunk.subarray(i, i + n), this.fill);
					this.fill += n;
					i += n;
					if (this.fill === this.frame.length) {
						const r = this.finish(this.frame, nowMs);
						if (r) out.push(r);
						this.frame = null;
					}
					continue;
				}
				const n = Math.min(5 - this.headLen, chunk.length - i);
				this.head.set(chunk.subarray(i, i + n), this.headLen);
				this.headLen += n;
				i += n;
				if (this.headLen < 5) continue;
				this.headLen = 0;
				const flags = this.head[0];
				const len = this.head[1] * 16777216 + (this.head[2] << 16) + (this.head[3] << 8) + this.head[4];
				if (len > MAX_FRAME) {
					this.dead = true;
					return out;
				}
				if (flags & 2) this.skip = len;
				else if (flags & 1) {
					this.sawReply = true;
					this.skip = len;
				} else if (flags !== 0 || len === 0 || len > MAX_PLAIN) this.skip = len;
				else {
					this.frame = new Uint8Array(len);
					this.fill = 0;
				}
			}
			return out;
		}
		finish(frame, nowMs) {
			const readings = parseLimitsFrame(frame, nowMs);
			if (!readings.length) return null;
			const hash = fnv1a(frame);
			const fresh = !this.seen.has(hash);
			this.seen.add(hash);
			return {
				signal: {
					source: "connect",
					readings
				},
				fresh,
				sawReply: this.sawReply
			};
		}
	};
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
	// src/lib/bridge.ts
	/** Messages from the page-world interceptor to the content script (window.postMessage). */
	var BRIDGE_SOURCE = "cce-interceptor";
	// src/page/interceptor.ts
	/**
	* Runs in the PAGE's own JavaScript world (manifest `world: "MAIN"`, document_start) so it can observe
	* claude.ai's fetch/XHR calls. It never changes a request or response and never reads conversation text:
	* it only looks at (a) the status of API calls, (b) `message_limit` events / limit frames in reply streams,
	* (c) the usage endpoint, and (d) the body of 429 responses. Results go to the content script through
	* window.postMessage, and nothing leaves the browser.
	*/
	(function install() {
		if (window.__cceInterceptor) return;
		window.__cceInterceptor = true;
		const mark = () => {
			if (!document.documentElement) return false;
			document.documentElement.setAttribute("data-cce-interceptor", "ready");
			return true;
		};
		if (!mark()) {
			const wait = new MutationObserver(() => mark() && wait.disconnect());
			wait.observe(document, { childList: true });
		}
		const MAX_BODY = 65536;
		let pendingSend = false;
		const post = (payload) => window.postMessage({
			source: BRIDGE_SOURCE,
			v: 1,
			payload
		}, window.location.origin);
		const enabled = () => document.documentElement?.getAttribute("data-cce-limits") !== "off";
		function classify(rawUrl, method) {
			let u;
			try {
				u = new URL(rawUrl, location.href);
			} catch {
				return null;
			}
			if (u.origin !== location.origin) return null;
			const p = u.pathname;
			const post_ = method.toUpperCase() === "POST";
			if (/^\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/(?:retry_)?completion$/.test(p)) return post_ ? "completion" : null;
			if (p.includes("/claudeai-rpc/")) return p.endsWith("/StreamTimeline") ? "timeline" : p.endsWith("/PerformAction") ? "perform" : "api";
			if (/^\/api\/organizations\/[^/]+\/usage$/.test(p)) return method.toUpperCase() === "GET" ? "usage" : null;
			return p.startsWith("/api/") ? "api" : null;
		}
		async function pump(res, onChunk) {
			const reader = res.body?.getReader();
			if (!reader) return;
			let total = 0;
			for (;;) {
				const { done, value } = await reader.read();
				if (done || !value) return;
				total += value.length;
				onChunk(value);
				if (total > 8388608) {
					reader.cancel().catch(() => void 0);
					return;
				}
			}
		}
		const signalFrom429 = (text, retryAfter) => {
			const s = parseLimitErrorBody(text.slice(0, MAX_BODY), Date.now());
			if (s) post({
				type: "signal",
				signal: withRetryAfter(s, retryAfter, Date.now())
			});
		};
		const signalFromHeaders = (get) => {
			const s = parseLimitHeaders(get, Date.now());
			if (s) post({
				type: "signal",
				signal: s
			});
		};
		function handleFetch(kind, res) {
			signalFromHeaders((n) => res.headers.get(n));
			if (res.status === 429) {
				const retryAfter = res.headers.get("retry-after");
				res.clone().text().then((t) => signalFrom429(t, retryAfter)).catch(() => void 0);
				return;
			}
			if (!res.ok) return;
			if (kind === "completion") {
				post({ type: "sent" });
				const sse = new SseLimitScanner();
				pump(res.clone(), (c) => sse.push(c, Date.now()).forEach((signal) => post({
					type: "signal",
					signal
				}))).catch(() => void 0);
			} else if (kind === "perform") pendingSend = true;
			else if (kind === "timeline") {
				const connect = new ConnectLimitScanner();
				pump(res.clone(), (c) => {
					for (const r of connect.push(c, Date.now())) {
						post({
							type: "signal",
							signal: r.signal
						});
						if (r.fresh && r.sawReply && pendingSend) {
							pendingSend = false;
							post({ type: "sent" });
						}
					}
				}).catch(() => void 0);
			} else if (kind === "usage") res.clone().json().then((j) => {
				const s = parseUsageEndpoint(j);
				if (s) post({
					type: "signal",
					signal: s
				});
			}).catch(() => void 0);
		}
		const nativeFetch = window.fetch;
		window.fetch = function(...args) {
			const promise = nativeFetch.apply(this, args);
			try {
				if (enabled()) {
					const [input, init] = args;
					const isReq = typeof Request !== "undefined" && input instanceof Request;
					const kind = classify(isReq ? input.url : String(input), init?.method ?? (isReq ? input.method : "GET"));
					if (kind) promise.then((res) => {
						try {
							handleFetch(kind, res);
						} catch {}
					}, () => void 0);
				}
			} catch {}
			return promise;
		};
		const proto = XMLHttpRequest.prototype;
		const nativeOpen = proto.open;
		const nativeSend = proto.send;
		proto.open = function(method, url, ...rest) {
			this.__cce = {
				method,
				url: String(url)
			};
			nativeOpen.call(this, method, url, ...rest);
		};
		proto.send = function(body) {
			try {
				const meta = this.__cce;
				const kind = meta && enabled() ? classify(meta.url, meta.method) : null;
				if (kind) this.addEventListener("loadend", () => {
					try {
						const text = this.responseType === "" || this.responseType === "text" ? this.responseText : "";
						signalFromHeaders((n) => this.getResponseHeader(n));
						if (this.status === 429) signalFrom429(text, this.getResponseHeader("retry-after"));
						else if (kind === "usage" && this.status === 200) {
							const s = parseUsageEndpoint(JSON.parse(text));
							if (s) post({
								type: "signal",
								signal: s
							});
						}
					} catch {}
				});
			} catch {}
			nativeSend.call(this, body);
		};
	})();
})();
