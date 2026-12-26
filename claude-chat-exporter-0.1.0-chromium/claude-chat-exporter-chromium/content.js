(function() {
	// \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod, mod.exports), cb = null), mod.exports);
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") {
			for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
				desc = __getOwnPropDesc(from, key);
				__defProp(to, key, {
					get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
					enumerable: !desc || desc.enumerable
				});
			}
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));
	// ../shared/src/markdown-utils.ts
	var import_browser_polyfill = /* @__PURE__ */ __toESM((/* @__PURE__ */ __commonJSMin(((exports, module, this$1) => {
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
	})))(), 1);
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
	[
		"You are taking over a conversation that started in a different AI chat. The full transcript follows below.",
		"",
		"1. Read all of it and absorb the context.",
		"2. Work out the current state: what has been built or decided, the constraints, and anything still open.",
		"3. Do not redo or re-explain steps that were already solved.",
		"4. Reply with a short summary of that state and what you understand should happen next, then continue from the last turn when I send my next message."
	].join("\n");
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
	var UUID$2 = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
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
				pageUrl: url.replace(UUID$2, "<id>").replace(/[?#].*$/, ""),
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
	// ../shared/src/parsers/skeleton.ts
	/**
	* Text-free outline of a page: tags, ids/testids and class names only, never content.
	* Safe to paste into a bug report so selectors can be fixed without seeing the conversation.
	*/
	function dumpSkeleton(root, opts = {}) {
		const maxNodes = opts.maxNodes ?? 600;
		const maxDepth = opts.maxDepth ?? 16;
		const lines = [];
		let count = 0;
		const walk = (el, depth) => {
			if (count >= maxNodes) return;
			count++;
			const attrs = [];
			for (const name of [
				"data-testid",
				"data-is-streaming",
				"role"
			]) {
				const v = el.getAttribute(name);
				if (v !== null) attrs.push(`${name}="${v}"`);
			}
			const cls = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean).slice(0, 12).join(".");
			const head = `${el.localName}${cls ? "." + cls : ""}${attrs.length ? ` [${attrs.join(" ")}]` : ""}`;
			lines.push(`${"  ".repeat(depth)}${head}`);
			if (depth >= maxDepth || [
				"pre",
				"table",
				"svg",
				"math"
			].includes(el.localName)) return;
			for (const child of Array.from(el.children)) walk(child, depth + 1);
		};
		walk(root, 0);
		if (count >= maxNodes) lines.push(`… truncated at ${maxNodes} nodes`);
		return lines.join("\n");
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
	var UUID$1 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	function conversationIdFromUrl(url) {
		return /\/chat\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(url)?.[1] ?? null;
	}
	function orgIdFromCookie(cookie) {
		const raw = /(?:^|;\s*)lastActiveOrg=([^;]+)/.exec(cookie)?.[1];
		if (!raw) return null;
		try {
			const v = decodeURIComponent(raw);
			return UUID$1.test(v) ? v : null;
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
	/** The JSON behind claude.ai's usage settings page. Undocumented; see docs/api-contract.md. */
	async function fetchUsage(deps) {
		return getJson(deps, `/api/organizations/${await resolveOrgId(deps)}/usage`);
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
	// ../shared/src/api/list.ts
	var isObj$2 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
	var s = (v) => typeof v === "string" && v ? v : void 0;
	/**
	* API CONTRACT: `GET /api/organizations/{org}/chat_conversations` returns an array of
	* `{ uuid, name, model, created_at, updated_at, is_starred }` (a wrapper object holding the array is tolerated).
	*/
	function parseConversationList(json) {
		return (Array.isArray(json) ? json : isObj$2(json) ? [
			"data",
			"conversations",
			"chat_conversations",
			"items",
			"results"
		].map((k) => json[k]).find(Array.isArray) ?? [] : []).flatMap((x) => isObj$2(x) && typeof x.uuid === "string" ? [{
			id: x.uuid,
			title: s(x.name)?.trim() || "Untitled conversation",
			model: s(x.model),
			createdAt: s(x.created_at),
			updatedAt: s(x.updated_at),
			starred: x.is_starred === true
		}] : []);
	}
	/** All conversations, newest first. Pages with limit/offset when the endpoint honours them, and stops when it does not. */
	async function fetchConversationList(deps, opts = {}) {
		const org = await resolveOrgId(deps);
		const size = opts.pageSize ?? 200;
		const base = `/api/organizations/${org}/chat_conversations`;
		const seen = /* @__PURE__ */ new Map();
		for (let page = 0; page < (opts.maxPages ?? 100); page++) {
			let json;
			try {
				json = await getJson(deps, `${base}?limit=${size}&offset=${page * size}`);
			} catch (e) {
				if (page > 0 || !(e instanceof ApiError) || !e.status || e.status < 400 || e.status >= 500) throw e;
				json = await getJson(deps, base);
				parseConversationList(json).forEach((c) => seen.set(c.id, c));
				break;
			}
			const items = parseConversationList(json);
			let added = 0;
			for (const c of items) if (!seen.has(c.id)) {
				seen.set(c.id, c);
				added++;
			}
			if (items.length < size || added === 0) break;
		}
		return [...seen.values()].sort((a, b) => Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? "") || a.title.localeCompare(b.title));
	}
	// ../shared/src/limits/signals.ts
	var isObj$1 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
	/** Unix seconds, unix milliseconds or an ISO string -> epoch milliseconds. */
	function toEpochMs(v) {
		if (typeof v === "number" && Number.isFinite(v) && v > 0) return v > 1e12 ? v : v * 1e3;
		if (typeof v === "string" && v) {
			const n = Date.parse(v);
			if (Number.isFinite(n)) return n;
		}
	}
	/**
	* `GET /api/organizations/{org}/usage`: { five_hour: { utilization: 0..100, resets_at: ISO }, seven_day: {...}, ... }.
	* Free accounts return nulls everywhere, which yields no signal.
	*/
	function parseUsageEndpoint(json) {
		if (!isObj$1(json)) return null;
		const readings = [];
		for (const [key, window] of [["five_hour", "5h"], ["seven_day", "7d"]]) {
			const w = json[key];
			if (!isObj$1(w)) continue;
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
	// ../shared/src/limits/banner.ts
	/**
	* Best-effort fallback: recognise the English banners/modals claude.ai shows near or at a limit.
	* Wording changes without notice, so this only supplements the network signals.
	*/
	var EXCEEDED = [
		/\b(?:you(?:'|’)?ve|you have|you(?:'|’)?re)\s+(?:reached|hit|exceeded)\b[^.\n]{0,60}\blimit\b/i,
		/\b(?:usage|message|session|weekly)\s+limit\s+reached\b/i,
		/\bout of (?:free )?messages\b/i
	];
	var WARNING = [/\b(?:approaching|nearing|close to)\b[^.\n]{0,40}\blimit\b/i, /\b\d+\s+messages?\s+(?:remaining|left)\b/i];
	var WEEKLY = /\bweek(?:ly)?\b|\b7[- ]?day\b/i;
	var WEEKDAYS = [
		"sun",
		"mon",
		"tue",
		"wed",
		"thu",
		"fri",
		"sat"
	];
	function parseClock(hour, minute, meridiem) {
		let h = Number(hour);
		const min = minute ? Number(minute) : 0;
		const ap = meridiem?.toLowerCase().replace(/\./g, "");
		if (ap === "pm" && h < 12) h += 12;
		if (ap === "am" && h === 12) h = 0;
		return h > 23 || min > 59 ? null : {
			h,
			min
		};
	}
	/** "resets in 2 hours 15 minutes" / "resets at 3:00 PM" / "resets Friday 9:00 AM" -> epoch ms. */
	function parseResetTime(text, now) {
		const rel = /\b(?:resets?|try again|available again)\s+in\s+(?:(\d+)\s*(?:days?|d)\b[\s,and]*)?(?:(\d+)\s*(?:hours?|hrs?|h)\b[\s,and]*)?(?:(\d+)\s*(?:minutes?|mins?|m)\b)?/i.exec(text);
		if (rel && (rel[1] || rel[2] || rel[3])) {
			const ms = (Number(rel[1] ?? 0) * 86400 + Number(rel[2] ?? 0) * 3600 + Number(rel[3] ?? 0) * 60) * 1e3;
			if (ms > 0) return now.getTime() + ms;
		}
		const at = /\b(?:resets?|until|try again)\s+(?:at\s+|on\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i.exec(text);
		if (at) {
			const clock = parseClock(at[2], at[3], at[4]);
			if (!clock) return void 0;
			const d = new Date(now);
			d.setHours(clock.h, clock.min, 0, 0);
			if (at[1]) {
				let add = (WEEKDAYS.indexOf(at[1].toLowerCase().slice(0, 3)) - d.getDay() + 7) % 7;
				if (add === 0 && d <= now) add = 7;
				d.setDate(d.getDate() + add);
			} else if (d <= now) d.setDate(d.getDate() + 1);
			return d.getTime();
		}
	}
	/**
	* Where conversation text lives. Banners are interface chrome, so anything in, containing, or typed into one of these is
	* ignored: a chat that merely talks about usage limits must never move the gauge.
	*/
	var MESSAGE_SELECTOR = [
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
	function touchesMessage(el) {
		return el.closest(MESSAGE_SELECTOR) !== null || el.querySelector(MESSAGE_SELECTOR) !== null;
	}
	function detectLimitBanner(text, now = /* @__PURE__ */ new Date()) {
		const t = text.replace(/\s+/g, " ").trim();
		if (!t || t.length > 800) return null;
		const exceeded = EXCEEDED.some((r) => r.test(t));
		const warning = !exceeded && WARNING.some((r) => r.test(t));
		if (!exceeded && !warning) return null;
		return {
			window: WEEKLY.test(t) ? "7d" : "5h",
			status: exceeded ? "exceeded" : "warning",
			utilization: exceeded ? 1 : void 0,
			resetsAt: parseResetTime(t, now)
		};
	}
	// ../shared/src/limits/state.ts
	var WINDOW_MS = {
		"5h": 18e6,
		"7d": 6048e5
	};
	/** claude.ai's reset times wobble by about a second between reads; treat these as the same window. */
	var JITTER_MS = 6e4;
	var RETAIN_MS = 6912e5;
	var emptyStore = () => ({
		v: 1,
		sent: [],
		latest: {}
	});
	var severity = {
		ok: 0,
		warning: 1,
		exceeded: 2
	};
	function recordSent(store, t) {
		const sent = [...store.sent, t].filter((x) => t - x < RETAIN_MS).slice(-2e3);
		return {
			...store,
			sent
		};
	}
	/**
	* Merge a new reading into the previous one for the same window.
	*  - older observations never overwrite newer ones;
	*  - jitter in `resetsAt` does not start a "new window": the first reset time seen is kept as the window id;
	*  - within a window, a lower utilization that arrives within 2 minutes is out-of-order noise and ignored.
	*/
	function mergeReading(prev, next) {
		if (!prev) return next;
		if (next.observedAt < prev.observedAt) return prev;
		const prevActive = prev.resetsAt === void 0 ? true : prev.resetsAt > next.observedAt - JITTER_MS;
		if (next.resetsAt === void 0) {
			if (!prevActive) return next;
			return {
				...prev,
				status: severity[next.status] >= severity[prev.status] ? next.status : prev.status,
				utilization: next.utilization ?? prev.utilization,
				observedAt: next.observedAt,
				source: next.source
			};
		}
		if (!(prev.resetsAt !== void 0 && Math.abs(prev.resetsAt - next.resetsAt) <= 6e4)) return next;
		const stale = next.utilization !== void 0 && prev.utilization !== void 0 && next.utilization < prev.utilization && next.observedAt - prev.observedAt < 12e4;
		return {
			...next,
			resetsAt: prev.resetsAt,
			utilization: stale ? prev.utilization : next.utilization,
			status: stale ? prev.status : next.status
		};
	}
	function applySignal(store, signal, observedAt) {
		const latest = { ...store.latest };
		for (const r of signal.readings) latest[r.window] = mergeReading(latest[r.window], {
			...r,
			observedAt,
			source: signal.source
		});
		return {
			...store,
			latest
		};
	}
	/** Sessions as claude.ai defines the 5h limit: a session starts at the first message and lasts 5 hours. */
	function currentSession(sent, now, len) {
		const sorted = [...sent].sort((a, b) => a - b);
		let start = null;
		let count = 0;
		for (const t of sorted) {
			if (t > now) break;
			if (start === null || t >= start + len) {
				start = t;
				count = 0;
			}
			count++;
		}
		return start !== null && start + len > now ? {
			start,
			count
		} : null;
	}
	function computeSnapshot(store, now) {
		const windows = {};
		for (const w of ["5h", "7d"]) {
			const len = WINDOW_MS[w];
			const r = store.latest[w];
			const base = {
				window: w,
				resetsInMs: null,
				ageMs: null
			};
			if (r) {
				if (r.resetsAt === void 0 ? now - r.observedAt < (r.source === "dom-banner" ? 18e5 : len) : r.resetsAt > now) {
					const percent = r.status === "exceeded" ? 100 : r.utilization !== void 0 ? Math.round(r.utilization * 100) : null;
					const from = r.resetsAt !== void 0 ? r.resetsAt - len : r.observedAt;
					windows[w] = {
						...base,
						state: "live",
						status: r.status,
						percent,
						resetsAt: r.resetsAt ?? null,
						resetsInMs: r.resetsAt !== void 0 ? r.resetsAt - now : null,
						source: r.source,
						ageMs: now - r.observedAt,
						messages: store.sent.filter((t) => t >= from && t <= now).length
					};
					continue;
				}
				windows[w] = {
					...base,
					state: "idle",
					status: "ok",
					percent: 0,
					resetsAt: null,
					source: r.source,
					ageMs: now - r.observedAt,
					messages: 0
				};
				continue;
			}
			const session = w === "5h" ? currentSession(store.sent, now, len) : (() => {
				const inWeek = store.sent.filter((t) => t > now - len && t <= now);
				return inWeek.length ? {
					start: Math.min(...inWeek),
					count: inWeek.length
				} : null;
			})();
			windows[w] = session ? {
				...base,
				state: "estimate",
				status: "ok",
				percent: null,
				resetsAt: session.start + len,
				resetsInMs: session.start + len - now,
				source: "local",
				messages: session.count
			} : {
				...base,
				state: "nodata",
				status: "ok",
				percent: null,
				resetsAt: null,
				source: null,
				messages: 0
			};
		}
		return {
			now,
			windows
		};
	}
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
	/** The usage endpoint: { five_hour, seven_day } each { utilization, resets_at } (all null on plans without limits). */
	function validateUsage(json) {
		if (!isObj(json)) return {
			state: "unexpected",
			detail: "The usage response is not a JSON object."
		};
		const windows = ["five_hour", "seven_day"].map((k) => json[k]).filter(isObj);
		if (!windows.length) return {
			state: "unexpected",
			detail: `Neither "five_hour" nor "seven_day" is present; fields are: ${list(Object.keys(json))}.`
		};
		const numeric = windows.filter((w) => typeof w.utilization === "number");
		if (!numeric.length) return {
			state: "empty",
			detail: "Claude returned the usage windows but no numbers (normal on plans without usage limits)."
		};
		return {
			state: "values",
			detail: `${numeric.length} window(s) with live numbers.`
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
	// ../shared/src/contract/shape.ts
	var ENUM_KEYS = /* @__PURE__ */ new Set([
		"sender",
		"stop_reason",
		"type",
		"command",
		"file_kind",
		"status",
		"model",
		"role",
		"rendering_mode"
	]);
	var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	var ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
	var MAX_KEYS = 60;
	var MAX_VARIANTS = 6;
	var MAX_DEPTH = 8;
	function keepString(key, parent) {
		if (!key) return false;
		if (key === "name") return parent?.type === "tool_use";
		return ENUM_KEYS.has(key);
	}
	function shapeOf(v, key, parent, depth = 0) {
		if (v === null) return "null";
		if (v === void 0) return "undefined";
		if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
		if (typeof v === "boolean") return "boolean";
		if (typeof v === "string") {
			if (keepString(key, parent)) return `=${v.slice(0, 40)}`;
			return UUID.test(v) ? "string:uuid" : ISO.test(v) ? "string:iso-date" : v === "" ? "string:empty" : "string";
		}
		if (depth >= MAX_DEPTH) return "…";
		if (Array.isArray(v)) {
			const variants = /* @__PURE__ */ new Map();
			for (const item of v.slice(0, 60)) {
				const s = shapeOf(item, void 0, void 0, depth + 1);
				variants.set(JSON.stringify(s), s);
				if (variants.size >= MAX_VARIANTS) break;
			}
			return {
				$array: v.length,
				$items: [...variants.values()]
			};
		}
		if (typeof v === "object") {
			const obj = v;
			const out = {};
			for (const k of Object.keys(obj).sort().slice(0, MAX_KEYS)) out[UUID.test(k) ? "<uuid>" : k] = shapeOf(obj[k], k, obj, depth + 1);
			return out;
		}
		return typeof v;
	}
	// ../shared/src/contract/selftest.ts
	var msg = (e) => e instanceof Error ? e.message : String(e);
	/**
	* Probe the live claude.ai session and report, item by item, whether it matches what this tool relies on.
	* Nothing here changes anything; it reads the same endpoints an export does.
	*/
	async function selfTestApi(env) {
		const checks = [];
		const shapes = {};
		const add = (id, label, status, detail) => void checks.push({
			id,
			label,
			status,
			detail
		});
		const deps = {
			fetch: env.fetch,
			cookie: env.document.cookie,
			origin: env.location.origin
		};
		const convId = conversationIdFromUrl(env.location.href);
		add("page", "On a conversation page", convId ? "pass" : "warn", convId ? "Found a conversation id in the address." : "Open a chat to test conversation export; the other checks still run.");
		try {
			const org = await resolveOrgId(deps);
			if (orgIdFromCookie(deps.cookie) === org) add("org", "Organization found", "pass", "From the lastActiveOrg cookie.");
			else {
				const orgs = await getJson(deps, "/api/organizations").catch(() => []);
				const many = Array.isArray(orgs) && orgs.filter((o) => o?.uuid).length > 1;
				add("org", "Organization found", many ? "warn" : "pass", many ? "From /api/organizations. You belong to several organizations and the first chat-capable one was picked; if lists or exports look empty, make sure the right one is active in claude.ai." : "From /api/organizations (the cookie was not readable).");
			}
		} catch (e) {
			add("org", "Organization found", "fail", msg(e));
		}
		if (!convId) {
			add("conversation", "Conversation data matches expectations", "skip", "No chat open.");
			add("render", "Conversation renders to Markdown", "skip", "No chat open.");
		} else try {
			const data = await fetchConversation(deps, convId);
			shapes.conversation = shapeOf(data);
			const { issues, stats } = validateConversation(data);
			const fail = issues.find((i) => i.level === "fail");
			const info = `${stats.messages} messages${stats.onBranch !== null ? `, ${stats.onBranch} on the active branch` : ""}; block types: ${stats.blockTypes.join(", ") || "none"}; tools: ${stats.tools.join(", ") || "none"}.`;
			add("conversation", "Conversation data matches expectations", fail ? "fail" : issues.length ? "warn" : "pass", issues.length ? `${issues.map((i) => i.message).join(" ")} (${info})` : info);
			try {
				const { conversation, diagnostics } = conversationFromApi(data, { url: env.location.href });
				add("render", "Conversation renders to Markdown", conversation.messages.length === 0 ? "fail" : diagnostics.warnings.length ? "warn" : "pass", conversation.messages.length === 0 ? "Rendering produced no messages." : `${conversation.messages.length} messages rendered${diagnostics.warnings.length ? `; ${diagnostics.warnings.join(" ")}` : "."}`);
			} catch (e) {
				add("render", "Conversation renders to Markdown", "fail", msg(e));
			}
		} catch (e) {
			add("conversation", "Conversation data matches expectations", "fail", e instanceof ApiError && e.status ? `${e.message} Claude may have changed or moved this endpoint.` : msg(e));
			add("render", "Conversation renders to Markdown", "skip", "No conversation data.");
		}
		try {
			const json = await fetchUsage(deps);
			shapes.usage = shapeOf(json);
			const u = validateUsage(json);
			add("usage", "Usage endpoint readable", u.state === "values" ? "pass" : "warn", u.state === "empty" ? `${u.detail} The gauge will use data from your messages instead.` : u.detail);
		} catch (e) {
			add("usage", "Usage endpoint readable", "warn", `${msg(e)} The gauge will rely on data seen while you chat.`);
		}
		try {
			const base = `/api/organizations/${await resolveOrgId(deps)}/chat_conversations`;
			let raw;
			try {
				raw = await getJson(deps, `${base}?limit=3&offset=0`);
			} catch {
				raw = await getJson(deps, base);
			}
			shapes.list = shapeOf(Array.isArray(raw) ? raw.slice(0, 3) : raw);
			const items = parseConversationList(raw);
			const noDate = items.filter((c) => !c.updatedAt).length;
			add("list", "Conversation list readable (bulk export)", items.length === 0 ? "warn" : noDate ? "warn" : "pass", items.length === 0 ? "The list came back empty or in a shape this tool does not recognise." : noDate ? `${noDate} of ${items.length} entries have no "updated_at", so "only changed" sync cannot tell what changed.` : `${items.length}${items.length >= 3 ? "+" : ""} conversations found with titles and dates.`);
		} catch (e) {
			add("list", "Conversation list readable (bulk export)", "fail", msg(e));
		}
		try {
			const dom = parseConversation(env.document, { url: env.location.href });
			add("dom", "Page reader (fallback)", convId && dom.conversation.messages.length === 0 ? "warn" : "pass", `${dom.conversation.messages.length} messages found in the page${convId && !dom.conversation.messages.length ? "; only matters if the API route fails" : ""}.`);
		} catch (e) {
			add("dom", "Page reader (fallback)", "warn", msg(e));
		}
		return {
			checks,
			shapes
		};
	}
	var SOURCES = [
		"sse",
		"connect",
		"usage-endpoint",
		"http-429",
		"http-headers",
		"dom-banner"
	];
	var STATUSES = [
		"ok",
		"warning",
		"exceeded"
	];
	var WINDOWS = ["5h", "7d"];
	var num = (v) => v === void 0 || typeof v === "number" && Number.isFinite(v);
	/** The page can post anything to itself, so the receiver re-validates every field before storing it. */
	function parseBridgeEvent(data) {
		const d = data;
		if (!d || d.source !== "cce-interceptor" || d.v !== 1 || !d.payload) return null;
		if (d.payload.type === "sent") return { type: "sent" };
		if (d.payload.type !== "signal" || !d.payload.signal) return null;
		const { source, readings } = d.payload.signal;
		if (!SOURCES.includes(source) || !Array.isArray(readings) || readings.length > 4) return null;
		const clean = [];
		for (const r of readings) {
			if (!WINDOWS.includes(r.window) || !STATUSES.includes(r.status) || !num(r.utilization) || !num(r.resetsAt)) return null;
			clean.push({
				window: r.window,
				status: r.status,
				utilization: r.utilization,
				resetsAt: r.resetsAt
			});
		}
		return {
			type: "signal",
			signal: {
				source,
				readings: clean
			}
		};
	}
	// src/lib/protocol.ts
	var DEFAULT_SETTINGS = {
		limitTracking: true,
		floatingButton: true,
		handoff: true,
		includeThinking: false
	};
	var KEY_SETTINGS = "cce.settings.v1";
	var KEY_LIMITS = "cce.limits.v1";
	// src/lib/storage.ts
	async function loadSettings() {
		const got = await import_browser_polyfill.default.storage.local.get(KEY_SETTINGS);
		return {
			...DEFAULT_SETTINGS,
			...got[KEY_SETTINGS]
		};
	}
	/** Only timestamps and numbers live here, never conversation text. */
	async function loadStore() {
		const got = (await import_browser_polyfill.default.storage.local.get(KEY_LIMITS))[KEY_LIMITS];
		if (!got || got.v !== 1 || !Array.isArray(got.sent) || typeof got.latest !== "object") return emptyStore();
		return got;
	}
	var queue = Promise.resolve();
	/** Serialised read-modify-write so bursts of events in one tab cannot clobber each other. */
	function updateStore(fn) {
		const run = queue.then(async () => {
			await import_browser_polyfill.default.storage.local.set({ [KEY_LIMITS]: fn(await loadStore()) });
		});
		queue = run.catch(() => void 0);
		return run.catch(() => void 0);
	}
	// src/content/index.ts
	/** Isolated-world fetch is the browser's own, so our API calls are never seen by the page-world interceptor. */
	var env = () => ({
		document,
		location,
		fetch: (...a) => window.fetch(...a)
	});
	var recordSignal = (signal) => updateStore((s) => applySignal(s, signal, Date.now()));
	/** Contract Guard: the API checks plus the checks only this script can do (watcher alive, storage, data received). */
	async function selfTest() {
		const { checks, shapes } = await selfTestApi(env());
		const extra = [];
		const watcher = document.documentElement.getAttribute("data-cce-interceptor") === "ready";
		extra.push({
			id: "interceptor",
			label: "Page-side limit watcher running",
			status: watcher ? "pass" : "fail",
			detail: watcher ? "Installed in this page." : "Not running in this tab. Reload the claude.ai tab once (needed after installing or updating)."
		});
		try {
			const key = "cce.selftest";
			await import_browser_polyfill.default.storage.local.set({ [key]: Date.now() });
			const ok = key in await import_browser_polyfill.default.storage.local.get(key);
			await import_browser_polyfill.default.storage.local.remove(key);
			extra.push({
				id: "storage",
				label: "Local storage works",
				status: ok ? "pass" : "fail",
				detail: ok ? "Read and write succeeded." : "Could not read back what was written."
			});
		} catch (e) {
			extra.push({
				id: "storage",
				label: "Local storage works",
				status: "fail",
				detail: e instanceof Error ? e.message : String(e)
			});
		}
		const s = await loadSettings();
		const snap = computeSnapshot(await loadStore(), Date.now());
		const live = ["5h", "7d"].filter((w) => snap.windows[w].state === "live");
		extra.push({
			id: "limits-data",
			label: "Usage data received",
			status: !s.limitTracking ? "warn" : live.length ? "pass" : "warn",
			detail: !s.limitTracking ? "Usage tracking is switched off in Settings." : live.length ? `Live readings for: ${live.join(", ")}.` : "No limit data yet. Press Refresh, or send a message in Claude."
		});
		return {
			checks: [...checks, ...extra],
			shapes
		};
	}
	async function handle(req) {
		try {
			switch (req.type) {
				case "CCE_LOAD": {
					const s = await loadSettings();
					return {
						ok: true,
						data: await loadConversation(env(), { includeThinking: s.includeThinking })
					};
				}
				case "CCE_SKELETON": return {
					ok: true,
					data: dumpSkeleton(document.body)
				};
				case "CCE_SELFTEST": return {
					ok: true,
					data: await selfTest()
				};
				case "CCE_LIST": return {
					ok: true,
					data: await fetchConversationList({
						fetch: env().fetch,
						cookie: document.cookie,
						origin: location.origin
					})
				};
				case "CCE_FETCH_CONV": {
					if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.id)) throw new ExportError("Not a conversation id.");
					const e = env();
					const s = await loadSettings();
					return {
						ok: true,
						data: conversationFromApi(await fetchConversation({
							fetch: e.fetch,
							cookie: document.cookie,
							origin: location.origin
						}, req.id), {
							url: `${location.origin}/chat/${req.id}`,
							includeThinking: s.includeThinking
						}).conversation
					};
				}
				case "CCE_FETCH_USAGE": {
					const signal = parseUsageEndpoint(await fetchUsage({
						fetch: env().fetch,
						cookie: document.cookie,
						origin: location.origin
					}));
					if (signal) await recordSignal(signal);
					return {
						ok: true,
						data: { updated: !!signal }
					};
				}
			}
		} catch (e) {
			return {
				ok: false,
				error: e instanceof ExportError || e instanceof Error ? e.message : String(e),
				status: e instanceof ApiError ? e.status : void 0
			};
		}
	}
	var tracking = true;
	function startBridge() {
		window.addEventListener("message", (ev) => {
			if (!tracking || ev.source !== window || ev.origin !== location.origin) return;
			const msg = parseBridgeEvent(ev.data);
			if (!msg) return;
			if (msg.type === "sent") updateStore((s) => recordSent(s, Date.now()));
			else recordSignal(msg.signal);
		});
	}
	var observer = null;
	var seenBanners = /* @__PURE__ */ new Map();
	var BANNER_SELECTOR = "[role=\"alert\"],[role=\"dialog\"],[role=\"status\"],[data-testid*=\"limit\"]";
	function checkBanner(el) {
		if (el.childElementCount > 30 || touchesMessage(el)) return;
		const text = el.textContent ?? "";
		if (text.length < 15 || text.length > 800) return;
		const reading = detectLimitBanner(text);
		if (!reading) return;
		const key = `${reading.window}:${reading.status}:${text.slice(0, 60)}`;
		if (Date.now() - (seenBanners.get(key) ?? 0) < 3e4) return;
		seenBanners.set(key, Date.now());
		recordSignal({
			source: "dom-banner",
			readings: [reading]
		});
	}
	function setBannerWatcher(on) {
		if (!on) {
			observer?.disconnect();
			observer = null;
			return;
		}
		if (observer || !document.body) return;
		observer = new MutationObserver((mutations) => {
			for (const m of mutations) m.addedNodes.forEach((n) => {
				if (n.nodeType !== 1) return;
				checkBanner(n);
				n.querySelectorAll?.(BANNER_SELECTOR).forEach(checkBanner);
			});
		});
		observer.observe(document.body, {
			childList: true,
			subtree: true
		});
		document.querySelectorAll(BANNER_SELECTOR).forEach(checkBanner);
	}
	async function exportMarkdownFromPage() {
		try {
			const s = await loadSettings();
			const { conversation, diagnostics } = await loadConversation(env(), { includeThinking: s.includeThinking });
			if (!conversation.messages.length) throw new ExportError("No messages found.");
			const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, "md");
			saveTextFile(document, renderMarkdown(conversation), name, "text/markdown;charset=utf-8");
			const w = diagnostics.warnings.length;
			showToast(document, `Exported ${conversation.messages.length} messages: ${name}${w ? ` (${w} warning${w > 1 ? "s" : ""}, see the extension popup)` : ""}`);
		} catch (e) {
			showToast(document, e instanceof ExportError ? e.message : `Export failed: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
		}
	}
	function setFloatingButton(on) {
		const id = "cce-fab-host";
		const existing = document.getElementById(id);
		if (!on) return existing?.remove();
		if (existing || !document.body) return;
		const host = document.createElement("div");
		host.id = id;
		host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483000;";
		const root = host.attachShadow({ mode: "open" });
		const style = document.createElement("style");
		style.textContent = `button{font:600 13px system-ui,sans-serif;padding:8px 12px;border-radius:999px;cursor:pointer;
    background:#1f5f8b;color:#fff;border:1px solid #1f5f8b;box-shadow:0 2px 8px rgba(0,0,0,.2);opacity:.85}
    button:hover,button:focus-visible{opacity:1}button:focus-visible{outline:2px solid #8cc0e8;outline-offset:2px}
    @media (prefers-color-scheme:dark){button{background:#8cc0e8;color:#0e1319;border-color:#8cc0e8}}`;
		const btn = document.createElement("button");
		btn.type = "button";
		btn.textContent = "Export MD";
		btn.title = "Download this conversation as Markdown";
		btn.addEventListener("click", () => void exportMarkdownFromPage());
		root.append(style, btn);
		document.body.append(host);
	}
	function applySettings(s) {
		tracking = s.limitTracking;
		document.documentElement.setAttribute("data-cce-limits", s.limitTracking ? "on" : "off");
		setBannerWatcher(s.limitTracking);
		setFloatingButton(s.floatingButton);
	}
	var HANDLED = /* @__PURE__ */ new Set([
		"CCE_LOAD",
		"CCE_SKELETON",
		"CCE_FETCH_USAGE",
		"CCE_SELFTEST",
		"CCE_LIST",
		"CCE_FETCH_CONV"
	]);
	if (!window.__cceLoaded) {
		window.__cceLoaded = true;
		import_browser_polyfill.default.runtime.onMessage.addListener((message) => {
			const req = message;
			return req && HANDLED.has(req.type) ? handle(req) : void 0;
		});
		startBridge();
		loadSettings().then(applySettings);
		import_browser_polyfill.default.storage.onChanged.addListener((changes, area) => {
			if (area === "local" && changes["cce.settings.v1"]) loadSettings().then(applySettings);
		});
	}
})();
