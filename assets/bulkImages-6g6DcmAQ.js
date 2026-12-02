import { w as watch, X as isRef, p as onBeforeUnmount, Y as onDeactivated, r as ref, o as onMounted, C as nextTick, Z as onActivated, a as onUnmounted, L as onUpdated, E as provide, U as reactive, l as computed, u as unref, K as getCurrentInstance, _ as isVNode, D as inject, m as createApp, $ as h, G as defineComponent, a0 as Comment, F as Fragment, a1 as onBeforeMount, q as createVNode, N as Teleport, s as withDirectives, v as vShow, T as Transition, S as mergeProps, b as openBlock, c as createElementBlock, n as normalizeStyle, d as createBaseVNode, t as toDisplayString, i as createCommentVNode, h as normalizeClass, y as createBlock, I as withCtx, M as resolveComponent, g as withModifiers, x as vModelText } from "./runtime-dom.esm-bundler-nCZpA0I4.js";
function isArray(val) {
  return Array.isArray(val);
}
function isFunction(val) {
  return typeof val === "function";
}
function isString(val) {
  return typeof val === "string";
}
function callOrReturn(fnOrValue, ...args) {
  if (isFunction(fnOrValue)) return fnOrValue(...args);
  return fnOrValue;
}
/*! js-cookie v3.0.5 | MIT */
function assign(target) {
  for (var i = 1; i < arguments.length; i++) {
    var source = arguments[i];
    for (var key in source) {
      target[key] = source[key];
    }
  }
  return target;
}
var defaultConverter = {
  read: function(value) {
    if (value[0] === '"') {
      value = value.slice(1, -1);
    }
    return value.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
  },
  write: function(value) {
    return encodeURIComponent(value).replace(
      /%(2[346BF]|3[AC-F]|40|5[BDE]|60|7[BCD])/g,
      decodeURIComponent
    );
  }
};
function init(converter, defaultAttributes) {
  function set(name2, value, attributes) {
    if (typeof document === "undefined") {
      return;
    }
    attributes = assign({}, defaultAttributes, attributes);
    if (typeof attributes.expires === "number") {
      attributes.expires = new Date(Date.now() + attributes.expires * 864e5);
    }
    if (attributes.expires) {
      attributes.expires = attributes.expires.toUTCString();
    }
    name2 = encodeURIComponent(name2).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
    var stringifiedAttributes = "";
    for (var attributeName in attributes) {
      if (!attributes[attributeName]) {
        continue;
      }
      stringifiedAttributes += "; " + attributeName;
      if (attributes[attributeName] === true) {
        continue;
      }
      stringifiedAttributes += "=" + attributes[attributeName].split(";")[0];
    }
    return document.cookie = name2 + "=" + converter.write(value, name2) + stringifiedAttributes;
  }
  function get(name2) {
    if (typeof document === "undefined" || arguments.length && !name2) {
      return;
    }
    var cookies = document.cookie ? document.cookie.split("; ") : [];
    var jar = {};
    for (var i = 0; i < cookies.length; i++) {
      var parts = cookies[i].split("=");
      var value = parts.slice(1).join("=");
      try {
        var found = decodeURIComponent(parts[0]);
        jar[found] = converter.read(value, found);
        if (name2 === found) {
          break;
        }
      } catch (e) {
      }
    }
    return name2 ? jar[name2] : jar;
  }
  return Object.create(
    {
      set,
      get,
      remove: function(name2, attributes) {
        set(
          name2,
          "",
          assign({}, attributes, {
            expires: -1
          })
        );
      },
      withAttributes: function(attributes) {
        return init(this.converter, assign({}, this.attributes, attributes));
      },
      withConverter: function(converter2) {
        return init(assign({}, this.converter, converter2), this.attributes);
      }
    },
    {
      attributes: { value: Object.freeze(defaultAttributes) },
      converter: { value: Object.freeze(converter) }
    }
  );
}
init(defaultConverter, { path: "/" });
function clamp(num2, min, max) {
  return Math.min(max, Math.max(min, num2));
}
function clampArrayRange(index, arr) {
  return clamp(index, 0, arr.length - 1);
}
function times(num2, fn) {
  return Array.from({ length: num2 }, (_, index) => fn(index));
}
function inBrowser() {
  return typeof window !== "undefined";
}
function getGlobalThis() {
  if (typeof globalThis !== "undefined") return globalThis;
  if (inBrowser()) return window;
  return typeof global !== "undefined" ? global : self;
}
const { hasOwnProperty } = Object.prototype;
function hasOwn(val, key) {
  return hasOwnProperty.call(val, key);
}
function inMobile() {
  return inBrowser() && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}
const objectToString = Object.prototype.toString;
function toTypeString(value) {
  return objectToString.call(value);
}
function toRawType(value) {
  return toTypeString(value).slice(8, -1);
}
function isArrayBuffer(val) {
  return toRawType(val) === "ArrayBuffer";
}
function isBoolean(val) {
  return typeof val === "boolean";
}
function isDataView(val) {
  return toRawType(val) === "DataView";
}
function isDate(val) {
  return toRawType(val) === "Date";
}
function isDOMException(val) {
  return toRawType(val) === "DOMException";
}
function isEmpty(val) {
  return val === void 0 || val === null || val === "" || isArray(val) && !val.length;
}
function isError(val) {
  return toRawType(val) === "Error";
}
function isMap(val) {
  return toRawType(val) === "Map";
}
function isObject(val) {
  return typeof val === "object" && val !== null;
}
function isPlainObject(val) {
  return toRawType(val) === "Object";
}
function isRegExp(val) {
  return toRawType(val) === "RegExp";
}
function isSet(val) {
  return toRawType(val) === "Set";
}
function isTypedArray(val) {
  return [
    "Int8Array",
    "Uint8Array",
    "Uint8ClampedArray",
    "Int16Array",
    "Uint16Array",
    "Int32Array",
    "Uint32Array",
    "Float32Array",
    "Float64Array",
    "BigInt64Array",
    "BigUint64Array"
  ].includes(toRawType(val));
}
function isEqualWith(value, other, fn) {
  const valueStack = /* @__PURE__ */ new WeakMap();
  const otherStack = /* @__PURE__ */ new WeakMap();
  function baseIsEqual(value2, other2, valueStack2, otherStack2) {
    if (fn(value2, other2) === true) return true;
    if (value2 === other2) return true;
    if (value2 !== value2 && other2 !== other2) return true;
    if (!isObject(value2) || !isObject(other2)) return value2 === other2;
    if (value2.constructor !== other2.constructor) return false;
    if (toRawType(value2) === "String" && toRawType(other2) === "String" || toRawType(value2) === "Number" && toRawType(other2) === "Number" || toRawType(value2) === "Boolean" && toRawType(other2) === "Boolean" || toRawType(value2) === "BigInt" && toRawType(other2) === "BigInt" || toRawType(value2) === "Symbol" && toRawType(other2) === "Symbol") return value2.valueOf() === other2.valueOf();
    if (isDate(value2) && isDate(other2)) return value2.getTime() === other2.getTime();
    if (isRegExp(value2) && isRegExp(other2)) return value2.source === other2.source && value2.flags === other2.flags;
    if (isError(value2) && isError(other2)) return value2.name === other2.name && value2.message === other2.message && value2.cause === other2.cause;
    if (isDOMException(value2) && isDOMException(other2)) return value2.name === other2.name && value2.message === other2.message;
    if (isTypedArray(value2) && isTypedArray(other2) || isDataView(value2) && isDataView(other2)) {
      if (value2.byteLength !== other2.byteLength) return false;
      const valueTypedArray = new Uint8Array(value2.buffer);
      const otherTypedArray = new Uint8Array(other2.buffer);
      return valueTypedArray.every((v, i) => v === otherTypedArray[i]);
    }
    if (isArrayBuffer(value2) && isArrayBuffer(other2)) {
      if (value2.byteLength !== other2.byteLength) return false;
      const valueTypedArray = new Uint8Array(value2);
      const otherTypedArray = new Uint8Array(other2);
      return valueTypedArray.every((v, i) => v === otherTypedArray[i]);
    }
    if (valueStack2.get(value2) === other2 && otherStack2.get(other2) === value2) return true;
    valueStack2.set(value2, other2);
    otherStack2.set(other2, value2);
    if (isMap(value2) && isMap(other2) || isSet(value2) && isSet(other2)) {
      if (value2.size !== other2.size) return false;
      const valueArray = [...value2];
      const otherArray = [...other2];
      const result = valueArray.every((v, i) => baseIsEqual(v, otherArray[i], valueStack2, otherStack2));
      valueStack2.delete(value2);
      otherStack2.delete(other2);
      return result;
    }
    if (isArray(value2) && isArray(other2)) {
      if (value2.length !== other2.length) return false;
      const result = value2.every((v, i) => baseIsEqual(v, other2[i], valueStack2, otherStack2));
      valueStack2.delete(value2);
      otherStack2.delete(other2);
      return result;
    }
    if (isPlainObject(value2) && isPlainObject(other2)) {
      const valueOwnKeys = [...Object.keys(value2), ...Object.getOwnPropertySymbols(value2)];
      const otherOwnKeys = [...Object.keys(other2), ...Object.getOwnPropertySymbols(other2)];
      if (valueOwnKeys.length !== otherOwnKeys.length) return false;
      const result = valueOwnKeys.every((k) => baseIsEqual(value2[k], other2[k], valueStack2, otherStack2));
      valueStack2.delete(value2);
      otherStack2.delete(other2);
      return result;
    }
    return false;
  }
  return baseIsEqual(value, other, valueStack, otherStack);
}
function isEqual(value, other) {
  return isEqualWith(value, other, () => void 0);
}
function isNumber(val) {
  return typeof val === "number";
}
function isNumeric(val) {
  return isNumber(val) || isString(val) && /^[-+]?\d+$/.test(val);
}
function isTruthy(v) {
  return Boolean(v);
}
function isWindow(val) {
  return val === window;
}
function supportTouch() {
  return inBrowser() && "ontouchstart" in window;
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function toNumber(val) {
  if (val == null) return 0;
  if (isString(val)) {
    val = parseFloat(val);
    val = Number.isNaN(val) ? 0 : val;
    return val;
  }
  if (isBoolean(val)) return Number(val);
  return val;
}
function removeItem(arr, item) {
  if (arr.length) {
    const index = arr.indexOf(item);
    if (index > -1) return arr.splice(index, 1);
  }
}
function uniq(arr) {
  return [...new Set(arr)];
}
function find(arr, fn, from = "start") {
  let i = from === "start" ? 0 : arr.length - 1;
  while (arr.length > 0 && i >= 0 && i <= arr.length - 1) {
    if (fn(arr[i], i, arr)) return [arr[i], i];
    from === "start" ? i++ : i--;
  }
  return [null, -1];
}
function removeArrayBlank(arr) {
  return arr.filter((item) => item != null);
}
function normalizeToArray(value) {
  return isArray(value) ? value : [value];
}
function cancelAnimationFrame(handle) {
  const globalThis2 = getGlobalThis();
  globalThis2.cancelAnimationFrame ? globalThis2.cancelAnimationFrame(handle) : globalThis2.clearTimeout(handle);
}
function classes$1(...classes2) {
  return classes2.map((className) => {
    if (isArray(className)) {
      const [condition, truthy, falsy = null] = className;
      return condition ? truthy : falsy;
    }
    return className;
  });
}
function camelize(s) {
  s = s.replace(/[-_](\w)/g, (_, p) => p.toUpperCase());
  return s.replace(s.charAt(0), s.charAt(0).toLowerCase());
}
function kebabCase(s) {
  return s.replace(/([A-Z])/g, " $1").replace(/[_\s]+/g, "-").trim().replace(/^-/, "").toLowerCase();
}
function pascalCase(s) {
  const ret = camelize(s);
  return ret.replace(ret.charAt(0), ret.charAt(0).toUpperCase());
}
function createNamespaceFn(namespace) {
  return (name2) => {
    const componentName = `${namespace}-${name2}`;
    const createBEM = (suffix) => {
      if (!suffix) return componentName;
      if (suffix[0] === "$") return suffix.replace("$", namespace);
      return suffix.startsWith("--") ? `${componentName}${suffix}` : `${componentName}__${suffix}`;
    };
    return {
      name: pascalCase(componentName),
      n: createBEM,
      classes: classes$1
    };
  };
}
function requestAnimationFrame(fn) {
  const globalThis2 = getGlobalThis();
  return globalThis2.requestAnimationFrame ? globalThis2.requestAnimationFrame(fn) : globalThis2.setTimeout(fn);
}
function doubleRaf() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}
function getStyle(element) {
  return window.getComputedStyle(element);
}
function getRect(element) {
  if (isWindow(element)) {
    const width = element.innerWidth;
    const height = element.innerHeight;
    const rect = {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      width,
      height
    };
    return {
      ...rect,
      toJSON: () => rect
    };
  }
  return element.getBoundingClientRect();
}
function getScrollLeft(element) {
  const left = "scrollLeft" in element ? element.scrollLeft : element.scrollX;
  return Math.max(left, 0);
}
function getScrollTop(element) {
  const top = "scrollTop" in element ? element.scrollTop : element.scrollY;
  return Math.max(top, 0);
}
function inViewport(element) {
  const { top, bottom, left, right } = getRect(element);
  const { width, height } = getRect(window);
  return left <= width && right >= 0 && top <= height && bottom >= 0;
}
function preventDefault(event) {
  if (event.cancelable === false) return;
  event.preventDefault();
}
function raf() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
}
function createStorage(storage) {
  return {
    ...storage,
    set(key, value) {
      if (value == null) return;
      if (!isString(value)) value = JSON.stringify(value);
      storage.setItem(key, value);
    },
    get(key) {
      const data = storage.getItem(key);
      try {
        return JSON.parse(data);
      } catch (err) {
        return data;
      }
    },
    remove(key) {
      storage.removeItem(key);
    }
  };
}
createStorage(getGlobalThis().sessionStorage);
createStorage(getGlobalThis().localStorage);
function call(fn, ...args) {
  if (isArray(fn)) return fn.map((f) => f(...args));
  if (fn) return fn(...args);
}
function throttle(fn, delay = 200) {
  let timer;
  let start = 0;
  return function loop(...args) {
    const now = performance.now();
    const elapsed = now - start;
    if (!start) start = now;
    if (timer) clearTimeout(timer);
    if (elapsed >= delay) {
      fn.apply(this, args);
      start = now;
    } else timer = setTimeout(() => {
      loop.apply(this, args);
    }, delay - elapsed);
  };
}
function enumOf(config) {
  const extractValues = Object.entries(config).reduce((result, [key, value]) => {
    result[key] = isPlainObject(value) ? value.value : value;
    return result;
  }, {});
  const configValues = Object.values(config);
  function label(v) {
    const valueObject = getValueObject(v);
    return (valueObject == null ? void 0 : valueObject.label) ? callOrReturn(valueObject.label) : "";
  }
  function description(v) {
    const valueObject = getValueObject(v);
    return (valueObject == null ? void 0 : valueObject.description) ? callOrReturn(valueObject.description) : "";
  }
  function values() {
    return configValues.map((option2) => isPlainObject(option2) ? option2.value : option2);
  }
  function labels() {
    return configValues.map((option2) => {
      if (isPlainObject(option2)) return option2.label ? callOrReturn(option2.label) : "";
      return "";
    });
  }
  function descriptions() {
    return configValues.map((option2) => {
      if (isPlainObject(option2)) return option2.description ? callOrReturn(option2.description) : "";
      return "";
    });
  }
  function resolveOption(option2) {
    const result = {};
    for (const key of Object.keys(option2)) result[key] = callOrReturn(option2[key]);
    return result;
  }
  function option(v) {
    const valueObject = getValueObject(v);
    if (valueObject) return resolveOption(valueObject);
    return {
      value: v,
      label: "",
      description: ""
    };
  }
  function options() {
    return configValues.map((option2) => {
      if (isPlainObject(option2)) return resolveOption(option2);
      return {
        value: option2,
        label: "",
        description: ""
      };
    });
  }
  function getValueObject(v) {
    return configValues.find((option2) => isPlainObject(option2) && option2.value === v);
  }
  return {
    ...extractValues,
    values,
    label,
    description,
    labels,
    descriptions,
    option,
    options
  };
}
function motion(options) {
  const { from, to, duration = 300, frame = () => {
  }, timingFunction = (value2) => value2, onStateChange = () => {
  } } = options;
  let state = "pending";
  let value = from;
  const distance = to - from;
  let ticker = void 0;
  let startTime = void 0;
  let pausedTime = void 0;
  let sleepTime = 0;
  function start() {
    if (state === "running" || state === "finished") return;
    setState("running");
    const now = performance.now();
    startTime = startTime != null ? startTime : now;
    sleepTime += pausedTime != null ? now - pausedTime : 0;
    pausedTime = void 0;
    tick();
    function tick() {
      ticker = requestAnimationFrame(() => {
        const progress = clamp((performance.now() - startTime - sleepTime) / duration, 0, 1);
        value = distance * timingFunction(progress) + from;
        if (progress >= 1) {
          setState("finished");
          frame({
            value: to,
            done: true
          });
          return;
        }
        frame({
          value,
          done: false
        });
        tick();
      });
    }
  }
  function pause() {
    if (state !== "running") return;
    cancelAnimationFrame(ticker);
    setState("paused");
    pausedTime = performance.now();
  }
  function reset() {
    cancelAnimationFrame(ticker);
    setState("pending");
    value = from;
    ticker = void 0;
    startTime = void 0;
    pausedTime = void 0;
    sleepTime = 0;
  }
  function getState() {
    return state;
  }
  function setState(_state) {
    state = _state;
    onStateChange(_state);
  }
  return {
    start,
    pause,
    reset,
    getState
  };
}
function toDataURL(file) {
  return new Promise((resolve) => {
    const fileReader = new FileReader();
    fileReader.onload = () => {
      resolve(fileReader.result);
    };
    fileReader.readAsDataURL(file);
  });
}
function baseRound(val, precision, fn) {
  precision = clamp(precision != null ? precision : 0, -292, 292);
  if (!precision) return fn(val);
  const [base, exponent = "0"] = `${val}`.split("e");
  const [roundedBase, roundedExponent = "0"] = `${fn(+`${base}e${+exponent + precision}`)}`.split("e");
  return +`${roundedBase}e${+roundedExponent - precision}`;
}
function floor(val, precision = 0) {
  return baseRound(val, precision, Math.floor);
}
function onSmartMounted(hook) {
  let isMounted = false;
  onMounted(() => {
    hook();
    nextTick(() => {
      isMounted = true;
    });
  });
  onActivated(() => {
    if (!isMounted) return;
    hook();
  });
}
function useEventListener(target, type, listener, options = {}) {
  if (!inBrowser()) return;
  const { passive = false, capture = false } = options;
  let listening = false;
  let cleaned = false;
  const getElement = (target2) => isFunction(target2) ? target2() : unref(target2);
  const add = (target2) => {
    if (listening || cleaned) return;
    const element = getElement(target2);
    if (element) {
      element.addEventListener(type, listener, {
        passive,
        capture
      });
      listening = true;
    }
  };
  const remove = (target2) => {
    if (!listening || cleaned) return;
    const element = getElement(target2);
    if (element) {
      element.removeEventListener(type, listener, { capture });
      listening = false;
    }
  };
  let watchStopHandle;
  if (isRef(target)) watchStopHandle = watch(() => target.value, (newValue, oldValue) => {
    remove(oldValue);
    add(newValue);
  });
  const cleanup = () => {
    watchStopHandle == null ? void 0 : watchStopHandle();
    remove(target);
    cleaned = true;
  };
  onSmartMounted(() => {
    add(target);
  });
  onBeforeUnmount(() => {
    remove(target);
  });
  onDeactivated(() => {
    remove(target);
  });
  return cleanup;
}
function useClickOutside(target, type, listener) {
  if (!inBrowser()) return;
  const handler = (event) => {
    const element = isFunction(target) ? target() : unref(target);
    if (element && !element.contains(event.target)) listener(event);
  };
  useEventListener(document, type, handler);
}
function onSmartUnmounted(hook) {
  let keepalive = false;
  onDeactivated(() => {
    keepalive = true;
    hook();
  });
  onUnmounted(() => {
    if (keepalive) return;
    hook();
  });
}
function keyInProvides(key) {
  return key in getCurrentInstance().provides;
}
function useParent(key) {
  if (!keyInProvides(key)) return {
    index: null,
    parentProvider: null,
    bindParent: null
  };
  const { childInstances, collect, clear, ...parentProvider } = inject(key);
  const childInstance = getCurrentInstance();
  const index = computed(() => childInstances.indexOf(childInstance));
  const bindParent = (childProvider) => {
    onMounted(() => {
      nextTick().then(() => {
        collect(childInstance, childProvider);
      });
    });
    onBeforeUnmount(() => {
      nextTick().then(() => {
        clear(childInstance, childProvider);
      });
    });
  };
  return {
    index,
    parentProvider,
    bindParent
  };
}
function flatVNodes(subTree) {
  const vNodes = [];
  const flat = (subTree2) => {
    if (subTree2 == null ? void 0 : subTree2.component) {
      flat(subTree2 == null ? void 0 : subTree2.component.subTree);
      return;
    }
    if (isArray(subTree2 == null ? void 0 : subTree2.children)) subTree2.children.forEach((child) => {
      if (isVNode(child)) {
        vNodes.push(child);
        flat(child);
      }
    });
  };
  flat(subTree);
  return vNodes;
}
function useChildren(key) {
  const parentInstance = getCurrentInstance();
  const childInstances = reactive([]);
  const childProviders = [];
  const length = computed(() => childInstances.length);
  const sortInstances = () => {
    const vNodes = flatVNodes(parentInstance.subTree);
    const pairs = childInstances.map((instance, index) => ({
      instance,
      provider: childProviders[index]
    }));
    const getVNodeIndex = (instance) => {
      const index = vNodes.indexOf(instance.vnode);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    pairs.sort((a, b) => getVNodeIndex(a.instance) - getVNodeIndex(b.instance));
    childInstances.splice(0, childInstances.length, ...pairs.map(({ instance }) => instance));
    childProviders.splice(0, childProviders.length, ...pairs.map(({ provider }) => provider));
  };
  const collect = (childInstance, childProvider) => {
    childInstances.push(childInstance);
    childProviders.push(childProvider);
    sortInstances();
  };
  const clear = (childInstance, childProvider) => {
    removeItem(childInstances, childInstance);
    removeItem(childProviders, childProvider);
  };
  const bindChildren = (parentProvider) => {
    provide(key, {
      childInstances,
      collect,
      clear,
      ...parentProvider
    });
  };
  onUpdated(sortInstances);
  return {
    length,
    childInstances,
    childProviders,
    bindChildren
  };
}
function onWindowResize(listener) {
  useEventListener(() => window, "resize", listener, { passive: true });
  useEventListener(() => window, "orientationchange", listener, { passive: true });
}
function useInitialized(source, value) {
  const initialized = ref(false);
  watch(source, (newValue) => {
    if (value === newValue) initialized.value = true;
  }, { immediate: true });
  return initialized;
}
function getDirection(x, y) {
  if (x > y) return "horizontal";
  if (y > x) return "vertical";
}
function useTouch() {
  const startX = ref(0);
  const startY = ref(0);
  const deltaX = ref(0);
  const deltaY = ref(0);
  const offsetX = ref(0);
  const offsetY = ref(0);
  const prevX = ref(0);
  const prevY = ref(0);
  const moveX = ref(0);
  const moveY = ref(0);
  const direction = ref();
  const touching = ref(false);
  const dragging = ref(false);
  const startTime = ref(0);
  const distance = ref(0);
  let draggingAnimationFrame = null;
  const resetTouch = () => {
    startX.value = 0;
    startY.value = 0;
    deltaX.value = 0;
    deltaY.value = 0;
    offsetX.value = 0;
    offsetY.value = 0;
    prevX.value = 0;
    prevY.value = 0;
    moveX.value = 0;
    moveY.value = 0;
    direction.value = void 0;
    touching.value = false;
    dragging.value = false;
    startTime.value = 0;
    distance.value = 0;
  };
  const startTouch = (event) => {
    resetTouch();
    const { clientX: x, clientY: y } = event.touches[0];
    startX.value = x;
    startY.value = y;
    prevX.value = x;
    prevY.value = y;
    touching.value = true;
    startTime.value = performance.now();
    dragging.value = false;
    if (draggingAnimationFrame) window.cancelAnimationFrame(draggingAnimationFrame);
  };
  const moveTouch = (event) => {
    const { clientX: x, clientY: y } = event.touches[0];
    dragging.value = true;
    deltaX.value = x - startX.value;
    deltaY.value = y - startY.value;
    offsetX.value = Math.abs(deltaX.value);
    offsetY.value = Math.abs(deltaY.value);
    distance.value = Math.sqrt(offsetX.value ** 2 + offsetY.value ** 2);
    moveX.value = x - prevX.value;
    moveY.value = y - prevY.value;
    if (!direction.value) direction.value = getDirection(offsetX.value, offsetY.value);
    prevX.value = x;
    prevY.value = y;
  };
  const endTouch = () => {
    touching.value = false;
    draggingAnimationFrame = window.requestAnimationFrame(() => {
      dragging.value = false;
    });
  };
  const isReachTop = (element) => {
    return getScrollTop(element) === 0 && deltaY.value > 0;
  };
  const isReachBottom = (element, offset = 1) => {
    const { scrollHeight, clientHeight, scrollTop } = element;
    const offsetBottom = Math.abs(scrollHeight - scrollTop - clientHeight);
    return deltaY.value < 0 && offsetBottom <= offset;
  };
  return {
    startX,
    startY,
    deltaX,
    deltaY,
    offsetX,
    offsetY,
    prevX,
    prevY,
    moveX,
    moveY,
    direction,
    touching,
    dragging,
    startTime,
    distance,
    resetTouch,
    startTouch,
    moveTouch,
    endTouch,
    isReachTop,
    isReachBottom
  };
}
function useClientId() {
  const instance = getCurrentInstance();
  const name2 = kebabCase(instance.type.name);
  const id = ref(void 0);
  onMounted(() => {
    id.value = `${name2}-${instance.uid}`;
  });
  return id;
}
function useWindowSize(options = {}) {
  const { initialWidth = 0, initialHeight = 0 } = options;
  const width = ref(initialWidth);
  const height = ref(initialHeight);
  const update = () => {
    if (!inBrowser()) return;
    width.value = window.innerWidth;
    height.value = window.innerHeight;
  };
  onSmartMounted(update);
  onWindowResize(update);
  return {
    width,
    height
  };
}
function useVModel(props2, key, options = {}) {
  const { passive = true, eventName, defaultValue, emit } = options;
  const event = eventName != null ? eventName : `onUpdate:${key.toString()}`;
  const getValue = () => {
    var _a;
    return (_a = props2[key]) != null ? _a : defaultValue;
  };
  if (!passive) return computed({
    get() {
      return getValue();
    },
    set(value) {
      emit ? emit(event, value) : call(props2[event], value);
    }
  });
  const proxy = ref(getValue());
  let shouldEmit = true;
  watch(() => props2[key], () => {
    shouldEmit = false;
    proxy.value = getValue();
    nextTick(() => {
      shouldEmit = true;
    });
  });
  watch(() => proxy.value, (newValue) => {
    if (!shouldEmit) return;
    emit ? emit(event, newValue) : call(props2[event], newValue);
  });
  return proxy;
}
function useMotion(options) {
  const value = ref(getter(options.from));
  const state = ref("pending");
  let ctx = createMotionContext();
  function getter(value2) {
    return isFunction(value2) ? value2() : value2;
  }
  function reset() {
    ctx.reset();
    value.value = getter(options.from);
    state.value = "pending";
    ctx = createMotionContext();
  }
  function start() {
    ctx.start();
  }
  function pause() {
    ctx.pause();
  }
  function createMotionContext() {
    return motion({
      from: getter(options.from),
      to: getter(options.to),
      duration: options.duration ? getter(options.duration) : 300,
      timingFunction: options.timingFunction,
      onStateChange(newState) {
        state.value = newState;
      },
      frame({ value: newValue, done }) {
        var _a;
        value.value = newValue;
        if (done) (_a = options.onFinished) == null ? void 0 : _a.call(options, value.value);
      }
    });
  }
  return {
    value,
    state,
    start,
    pause,
    reset
  };
}
function useResizeObserver(target, callback) {
  if (!inBrowser() || typeof ResizeObserver === "undefined") return;
  let observer;
  let observedElement;
  let cleaned = false;
  const getElement = (target2) => isFunction(target2) ? target2() : unref(target2);
  const observe = (target2) => {
    if (cleaned) return;
    const element = getElement(target2);
    if (!element || element === observedElement) return;
    unobserve();
    observer = new ResizeObserver(callback);
    observer.observe(element);
    observedElement = element;
  };
  const unobserve = () => {
    observer == null ? void 0 : observer.disconnect();
    observer = void 0;
    observedElement = void 0;
  };
  let watchStopHandle;
  if (isRef(target)) watchStopHandle = watch(() => target.value, () => observe(target));
  const cleanup = () => {
    watchStopHandle == null ? void 0 : watchStopHandle();
    unobserve();
    cleaned = true;
  };
  onSmartMounted(() => observe(target));
  onBeforeUnmount(unobserve);
  onDeactivated(unobserve);
  return cleanup;
}
var __defProp$1 = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols$1 = Object.getOwnPropertySymbols;
var __hasOwnProp$1 = Object.prototype.hasOwnProperty;
var __propIsEnum$1 = Object.prototype.propertyIsEnumerable;
var __defNormalProp$1 = (obj, key, value) => key in obj ? __defProp$1(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues$1 = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp$1.call(b, prop))
      __defNormalProp$1(a, prop, b[prop]);
  if (__getOwnPropSymbols$1)
    for (var prop of __getOwnPropSymbols$1(b)) {
      if (__propIsEnum$1.call(b, prop))
        __defNormalProp$1(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
function pickProps(props2, propsKey) {
  return isArray(propsKey) ? propsKey.reduce((pickedProps, key) => {
    pickedProps[key] = props2[key];
    return pickedProps;
  }, {}) : props2[propsKey];
}
function withInstall(component, target) {
  const componentWithInstall = target != null ? target : component;
  componentWithInstall.install = function(app) {
    const { name: name2 } = component;
    if (name2) {
      app.component(name2, component);
    }
  };
  return componentWithInstall;
}
function withPropsDefaultsSetter(target, props2) {
  target.setPropsDefaults = function(defaults) {
    Object.entries(defaults).forEach(([key, value]) => {
      const prop = props2[key];
      if (prop == null) {
        return;
      }
      if (isPlainObject(prop)) {
        props2[key] = __spreadProps(__spreadValues$1({}, prop), {
          default: value
        });
        return;
      }
      props2[key] = {
        type: prop,
        default: value
      };
    });
  };
}
function mount(component) {
  const app = createApp(component);
  const host = document.createElement("div");
  document.body.appendChild(host);
  return {
    instance: app.mount(host),
    unmount() {
      app.unmount();
      if (host.parentNode) {
        document.body.removeChild(host);
      }
    }
  };
}
function mountInstance(component, props2 = {}, eventListener = {}) {
  const Host = {
    setup() {
      return () => h(component, __spreadValues$1(__spreadValues$1({}, props2), eventListener));
    }
  };
  const { unmount } = mount(Host);
  return { unmountInstance: unmount };
}
function flatFragment(vNodes) {
  const result = [];
  vNodes.forEach((vNode) => {
    if (vNode.type === Comment) {
      return;
    }
    if (vNode.type === Fragment && isArray(vNode.children)) {
      result.push(...flatFragment(vNode.children));
      return;
    }
    result.push(vNode);
  });
  return result;
}
function isZodRule(rule) {
  return isPlainObject(rule) && isFunction(rule.safeParseAsync);
}
function isZodResult(result) {
  return isPlainObject(result) && hasOwn(result, "success");
}
function useValidation() {
  const errorMessage = ref("");
  const validate = (ruleOrRules, value, apis) => __async(null, null, function* () {
    const rules = normalizeToArray(ruleOrRules).filter((rule) => isZodRule(rule) || isFunction(rule));
    const results = yield Promise.all(
      rules.map((rule) => isZodRule(rule) ? rule.safeParseAsync(value) : rule(value, apis))
    );
    resetValidation();
    return !results.some((result) => {
      if (isZodResult(result)) {
        if (result.success === false) {
          errorMessage.value = result.error.issues[0].message;
          return true;
        }
      } else if (result !== true) {
        errorMessage.value = String(result);
        return true;
      }
      return false;
    });
  });
  const resetValidation = () => {
    errorMessage.value = "";
  };
  const validateWithTrigger = (validateTrigger, trigger, rules, value, apis) => __async(null, null, function* () {
    if (validateTrigger.includes(trigger)) {
      (yield validate(rules, value, apis)) && (errorMessage.value = "");
    }
  });
  return {
    errorMessage,
    validate,
    resetValidation,
    validateWithTrigger
  };
}
function useRouteListener(listener) {
  useEventListener(() => window, "hashchange", listener);
  useEventListener(() => window, "popstate", listener);
}
function useTeleport() {
  const disabled = ref(false);
  onActivated(() => {
    disabled.value = false;
  });
  onDeactivated(() => {
    disabled.value = true;
  });
  return {
    disabled
  };
}
const createNamespace = createNamespaceFn("var");
function defineListenerProp(fallback) {
  return {
    type: [Function, Array],
    default: fallback
  };
}
function formatElevation(elevation, defaultLevel) {
  if (elevation === false) {
    return null;
  }
  if (elevation === true && defaultLevel) {
    elevation = defaultLevel;
  }
  return `var-elevation--${elevation}`;
}
const MaybeVNode = defineComponent({
  props: {
    is: {
      type: [String, Number, Boolean, Object, Array]
    },
    tag: {
      type: String,
      default: "span"
    }
  },
  setup(props2) {
    return () => isString(props2.is) ? h(props2.tag, props2.is) : props2.is;
  }
});
const context = {
  locks: {},
  zIndex: 2e3,
  enableRipple: true
};
var stdin_default$2 = reactive(context);
const { n: n$1 } = createNamespace("");
function resolveLock() {
  const lockCounts = Object.keys(stdin_default$2.locks).length;
  lockCounts <= 0 ? document.body.classList.remove(n$1("$--lock")) : document.body.classList.add(n$1("$--lock"));
}
function addLock(uid) {
  stdin_default$2.locks[uid] = 1;
  resolveLock();
}
function releaseLock(uid) {
  delete stdin_default$2.locks[uid];
  resolveLock();
}
function useLock(source, useSource) {
  const { uid } = getCurrentInstance();
  if (useSource) {
    watch(useSource, (newValue) => {
      if (newValue === false) {
        releaseLock(uid);
      } else if (newValue === true && source() === true) {
        addLock(uid);
      }
    });
  }
  watch(source, (newValue) => {
    if (useSource && useSource() === false) {
      return;
    }
    if (newValue === true) {
      addLock(uid);
    } else {
      releaseLock(uid);
    }
  });
  onBeforeMount(() => {
    if (useSource && useSource() === false) {
      return;
    }
    if (source() === true) {
      addLock(uid);
    }
  });
  onUnmounted(() => {
    if (useSource && useSource() === false) {
      return;
    }
    if (source() === true) {
      releaseLock(uid);
    }
  });
  onActivated(() => {
    if (useSource && useSource() === false) {
      return;
    }
    if (source() === true) {
      addLock(uid);
    }
  });
  onDeactivated(() => {
    if (useSource && useSource() === false) {
      return;
    }
    if (source() === true) {
      releaseLock(uid);
    }
  });
}
const stack = [];
function useStack(activeGetter, zIndex) {
  const { uid } = getCurrentInstance();
  watch(activeGetter, (isActive) => {
    if (isActive && !getStackItem(uid)) {
      pushStackItem();
    } else {
      setTimeout(() => {
        removeItem(stack, getStackItem(uid));
      });
    }
  });
  onSmartMounted(() => {
    if (activeGetter()) {
      pushStackItem();
    }
  });
  onSmartUnmounted(() => {
    removeItem(stack, getStackItem(uid));
  });
  function onStackTop() {
    if (stack.length === 0) {
      return true;
    }
    stack.sort((a, b) => a.zIndex.value - b.zIndex.value);
    return stack[stack.length - 1].uid === uid;
  }
  function pushStackItem() {
    if (getStackItem(uid)) {
      return;
    }
    stack.push({ uid, zIndex });
  }
  function getStackItem(uid2) {
    return stack.find((item) => item.uid === uid2);
  }
  return {
    onStackTop
  };
}
function useZIndex(source, count) {
  const zIndex = ref(stdin_default$2.zIndex);
  watch(
    source,
    (newValue) => {
      if (newValue) {
        stdin_default$2.zIndex += count;
        zIndex.value = stdin_default$2.zIndex;
      }
    },
    { immediate: true }
  );
  return { zIndex };
}
const props = {
  show: Boolean,
  position: {
    type: String,
    default: "center"
  },
  transition: String,
  overlay: {
    type: Boolean,
    default: true
  },
  overlayClass: String,
  overlayStyle: Object,
  lockScroll: {
    type: Boolean,
    default: true
  },
  closeOnClickOverlay: {
    type: Boolean,
    default: true
  },
  closeOnKeyEscape: {
    type: Boolean,
    default: true
  },
  defaultStyle: {
    type: Boolean,
    default: true
  },
  zIndex: Number,
  safeArea: Boolean,
  safeAreaTop: Boolean,
  teleport: {
    type: [String, Object, Boolean],
    default: "body"
  },
  onOpen: defineListenerProp(),
  onOpened: defineListenerProp(),
  onClose: defineListenerProp(),
  onClosed: defineListenerProp(),
  onKeyEscape: defineListenerProp(),
  onClickOverlay: defineListenerProp(),
  "onUpdate:show": defineListenerProp(),
  // internal for Dialog
  onRouteChange: defineListenerProp()
};
const POPUP_BIND_POPUP_ITEM_KEY = /* @__PURE__ */ Symbol("POPUP_BIND_POPUP_ITEM_KEY");
function usePopup() {
  const { bindParent, parentProvider, index } = useParent(POPUP_BIND_POPUP_ITEM_KEY);
  return {
    index,
    popup: parentProvider,
    bindPopup: bindParent
  };
}
function usePopupItems() {
  const { bindChildren, childProviders, length } = useChildren(POPUP_BIND_POPUP_ITEM_KEY);
  return {
    length,
    popupItems: childProviders,
    bindPopupItems: bindChildren
  };
}
var __defProp = Object.defineProperty;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
const {
  name,
  n,
  classes
} = createNamespace("popup");
var stdin_default$1 = defineComponent({
  name,
  inheritAttrs: false,
  props,
  setup(props2, {
    slots,
    attrs
  }) {
    const rendered = useInitialized(() => props2.show, true);
    const {
      zIndex
    } = useZIndex(() => props2.show, 3);
    const normalizedZIndex = computed(() => {
      var _a;
      return (_a = props2.zIndex) != null ? _a : zIndex.value;
    });
    const {
      onStackTop
    } = useStack(() => props2.show, normalizedZIndex);
    const {
      disabled
    } = useTeleport();
    const {
      bindPopupItems
    } = usePopupItems();
    useLock(() => props2.show, () => props2.lockScroll);
    watch(() => props2.show, (newValue) => {
      newValue ? call(props2.onOpen) : call(props2.onClose);
    });
    bindPopupItems({
      show: computed(() => props2.show)
    });
    useEventListener(() => window, "keydown", handleKeydown);
    useRouteListener(() => call(props2.onRouteChange));
    function hidePopup() {
      const {
        closeOnClickOverlay,
        onClickOverlay
      } = props2;
      call(onClickOverlay);
      if (!closeOnClickOverlay) {
        return;
      }
      call(props2["onUpdate:show"], false);
    }
    function renderOverlay() {
      const {
        overlayClass = "",
        overlayStyle
      } = props2;
      return createVNode("div", {
        "class": classes(n("overlay"), overlayClass),
        "style": __spreadValues({
          zIndex: normalizedZIndex.value - 1
        }, overlayStyle),
        "onClick": hidePopup
      }, null);
    }
    function renderContent() {
      return withDirectives(createVNode("div", mergeProps({
        "class": classes(n("content"), n(`--${props2.position}`), [props2.defaultStyle, n("--content-background-color")], [props2.defaultStyle, n("$-elevation--3")], [props2.safeArea, n("--safe-area")], [props2.safeAreaTop, n("--safe-area-top")]),
        "style": {
          zIndex: normalizedZIndex.value
        },
        "role": "dialog",
        "aria-modal": "true"
      }, attrs), [rendered.value && call(slots.default)]), [[vShow, props2.show]]);
    }
    function renderPopup() {
      return createVNode(Transition, {
        "name": n("$-fade"),
        "onAfterEnter": props2.onOpened,
        "onAfterLeave": props2.onClosed
      }, {
        default: () => [withDirectives(createVNode("div", {
          "class": classes(n("$--box"), n(), [!props2.overlay, n("--pointer-events-none")]),
          "style": {
            zIndex: normalizedZIndex.value - 2
          }
        }, [props2.overlay && renderOverlay(), createVNode(Transition, {
          "name": props2.transition || n(`$-pop-${props2.position}`)
        }, {
          default: () => [renderContent()]
        })]), [[vShow, props2.show]])]
      });
    }
    function handleKeydown(event) {
      if (!onStackTop() || event.key !== "Escape" || !props2.show) {
        return;
      }
      call(props2.onKeyEscape);
      if (!props2.closeOnKeyEscape) {
        return;
      }
      preventDefault(event);
      call(props2["onUpdate:show"], false);
    }
    return () => {
      const {
        teleport
      } = props2;
      if (teleport) {
        return createVNode(Teleport, {
          "to": teleport,
          "disabled": disabled.value
        }, {
          default: () => [renderPopup()]
        });
      }
      return renderPopup();
    };
  }
});
withInstall(stdin_default$1);
withPropsDefaultsSetter(stdin_default$1, props);
var stdin_default = stdin_default$1;
const _hoisted_1$2 = ["width", "height", "innerHTML"];
const _sfc_main$2 = {
  __name: "AppIcon",
  props: {
    name: { type: String, required: true },
    size: { type: [Number, String], default: 18 }
  },
  setup(__props) {
    const PATHS = {
      cart: '<path d="M5 4h2.2l2 12h9.3l2-9H8.4"/><circle cx="10" cy="19.6" r="1.2"/><circle cx="17.6" cy="19.6" r="1.2"/>',
      box: '<path d="M4 8.4 12 4l8 4.4v7.2L12 20l-8-4.4z"/><path d="M4 8.4 12 12.8l8-4.4M12 12.8V20"/>',
      list: '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
      table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9 9.5v10M15 9.5v10"/>',
      chart: '<path d="M4 19h16"/><path d="M7 16V9M12 16V5M17 16v-4"/>',
      user: '<circle cx="12" cy="8.4" r="3.5"/><path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6"/>',
      layers: '<path d="m12 4 8 4-8 4-8-4z"/><path d="m4 12 8 4 8-4M4 16l8 4 8-4"/>',
      shop: '<path d="M4 9l1.6-4h12.8L20 9"/><path d="M5 9v10h14V9"/><path d="M9.5 19v-5h5v5"/>',
      plus: '<path d="M12 6v12M6 12h12"/>',
      minus: '<path d="M6 12h12"/>',
      search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
      back: '<path d="m15 5-7 7 7 7"/>',
      chev: '<path d="m9 5 7 7-7 7"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      upload: '<path d="M12 18V8m0 0-3.5 3.5M12 8l3.5 3.5"/><path d="M5 4h14"/>',
      download: '<path d="M12 4v10m0 0-3.5-3.5M12 14l3.5-3.5"/><path d="M5 18h14"/>',
      link: '<path d="M10 14a4 4 0 0 1 0-5.7l3-3a4 4 0 0 1 5.7 5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 1 0 5.7l-3 3a4 4 0 0 1-5.7-5.7l1.5-1.5"/>',
      cloud: '<path d="M7.2 18.5h9.8a4.2 4.2 0 0 0 .8-8.3 6.4 6.4 0 0 0-12.3-1.5 4.6 4.6 0 0 0 1.7 9.8z"/><path d="M12 11v6m0 0-2.7-2.7M12 17l2.7-2.7"/>',
      alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.2"/>',
      check: '<path d="m5 13 5 5 9-11"/>',
      edit: '<path d="M4 20h4l10-10-4-4-10 10z"/><path d="M14 6l4 4"/>',
      trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2M6 7l1 13h10l1-13"/>',
      split: '<path d="M4 6h6v6"/><path d="M20 18h-6v-6"/><path d="M10 12 4.5 6.5M14 12l5.5 5.5"/>',
      clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l3 2"/>',
      /* 日志/历史：逆时针回卷的箭头 + 时间指针，比单纯一个钟更像"记录" */
      history: '<path d="M3.6 12a8.4 8.4 0 1 0 2.7-6.1"/><path d="M3 4.4v4.6h4.6"/><path d="M12 8v4.2l3 1.8"/>',
      /* 操作日志：带项目符号的清单（比回卷箭头、单页纸更像「一条条记录」） */
      log: '<path d="M4.2 6.2h2M4.2 12h2M4.2 17.8h2"/><circle cx="4.2" cy="6.2" r="1.1"/><circle cx="4.2" cy="12" r="1.1"/><circle cx="4.2" cy="17.8" r="1.1"/><path d="M9 6.2h11M9 12h11M9 17.8h7.5"/>',
      /* 扫码：四角取景框 + 条码竖线 */
      redo: '<path d="M4 11a8 8 0 1 1 2.3 6"/><path d="M4 5v6h6"/>',
      /* 抹零：一条从左到右的毛笔涂抹痕。两端收锋、中段略厚，带一点 S 弯和毛边，
         不再是多段刷痕；横向再拉长 9%，36px 下更像一整条擦过去的痕迹。 */
      wipe: '<path fill="currentColor" stroke="none" d="M2.27 13.36L2.39 13.28L2.53 13.26L2.70 13.36L2.91 13.58L3.14 13.89L3.38 14.24L3.61 14.55L3.81 14.78L4.00 14.95L4.18 15.08L4.35 15.21L4.52 15.31L4.68 15.39L4.83 15.43L4.96 15.41L5.07 15.33L5.19 15.24L5.31 15.22L5.46 15.27L5.63 15.38L5.79 15.51L5.94 15.59L6.08 15.61L6.21 15.61L6.35 15.63L6.49 15.71L6.65 15.83L6.80 15.95L6.94 16.01L7.06 16.00L7.17 15.91L7.27 15.82L7.38 15.77L7.51 15.79L7.64 15.85L7.78 15.90L7.90 15.91L8.01 15.88L8.12 15.83L8.23 15.83L8.36 15.90L8.50 16.03L8.64 16.16L8.77 16.25L8.88 16.25L8.98 16.19L9.08 16.13L9.19 16.10L9.31 16.13L9.42 16.18L9.53 16.21L9.64 16.18L9.73 16.09L9.83 16.00L9.93 15.97L10.05 16.03L10.16 16.15L10.28 16.29L10.39 16.38L10.50 16.40L10.60 16.39L10.70 16.38L10.81 16.42L10.91 16.51L11.02 16.61L11.12 16.65L11.22 16.62L11.31 16.52L11.41 16.41L11.50 16.35L11.60 16.37L11.70 16.44L11.80 16.52L11.90 16.56L12.00 16.54L12.10 16.50L12.20 16.49L12.29 16.55L12.39 16.65L12.48 16.76L12.58 16.81L12.68 16.78L12.78 16.67L12.89 16.55L12.99 16.47L13.09 16.45L13.19 16.47L13.29 16.46L13.40 16.41L13.51 16.31L13.62 16.20L13.73 16.14L13.83 16.16L13.93 16.24L14.02 16.34L14.12 16.38L14.23 16.36L14.35 16.28L14.47 16.20L14.58 16.16L14.69 16.17L14.80 16.19L14.91 16.18L15.03 16.10L15.17 15.97L15.30 15.83L15.43 15.74L15.55 15.74L15.65 15.80L15.76 15.88L15.87 15.91L15.99 15.89L16.12 15.84L16.24 15.81L16.36 15.84L16.46 15.91L16.57 15.99L16.68 16.02L16.82 15.96L16.97 15.84L17.13 15.70L17.28 15.61L17.41 15.59L17.53 15.61L17.65 15.64L17.79 15.62L17.94 15.55L18.09 15.47L18.23 15.42L18.36 15.45L18.47 15.54L18.58 15.63L18.70 15.68L18.84 15.64L19.01 15.54L19.17 15.43L19.33 15.36L19.47 15.34L19.62 15.31L19.79 15.18L20.00 14.95L20.23 14.64L20.46 14.29L20.69 14.00L20.89 13.80L21.06 13.68L21.23 13.61L21.39 13.55L21.55 13.47L21.71 13.42L22.31 11.30L22.16 11.32L22.04 11.23L21.96 11.00L21.92 10.64L21.89 10.24L21.85 9.87L21.78 9.57L21.70 9.33L21.62 9.10L21.55 8.84L21.47 8.60L21.36 8.45L21.22 8.42L21.06 8.46L20.89 8.52L20.75 8.51L20.63 8.39L20.53 8.21L20.42 8.04L20.30 7.92L20.17 7.86L20.03 7.80L19.90 7.69L19.80 7.52L19.69 7.33L19.56 7.20L19.42 7.17L19.25 7.21L19.09 7.24L18.95 7.19L18.83 7.05L18.71 6.89L18.58 6.75L18.44 6.67L18.29 6.62L18.15 6.54L18.03 6.37L17.91 6.15L17.79 5.95L17.66 5.84L17.50 5.82L17.33 5.86L17.16 5.88L17.01 5.82L16.87 5.72L16.72 5.63L16.56 5.60L16.40 5.63L16.23 5.65L16.07 5.60L15.93 5.45L15.79 5.27L15.65 5.12L15.49 5.06L15.32 5.09L15.15 5.13L14.98 5.13L14.82 5.08L14.66 5.01L14.50 4.99L14.33 5.05L14.15 5.15L13.98 5.21L13.82 5.17L13.66 5.04L13.50 4.89L13.34 4.78L13.18 4.76L13.01 4.78L12.84 4.77L12.67 4.71L12.51 4.62L12.34 4.55L12.17 4.57L12.00 4.67L11.83 4.80L11.67 4.87L11.50 4.85L11.33 4.76L11.16 4.68L10.99 4.66L10.82 4.70L10.66 4.74L10.49 4.73L10.31 4.66L10.14 4.57L9.97 4.55L9.81 4.64L9.65 4.81L9.50 4.98L9.35 5.09L9.18 5.13L9.02 5.13L8.86 5.17L8.70 5.27L8.55 5.40L8.40 5.48L8.24 5.48L8.06 5.42L7.89 5.36L7.73 5.39L7.59 5.51L7.45 5.68L7.31 5.83L7.16 5.91L7.01 5.95L6.86 6.00L6.72 6.11L6.59 6.27L6.46 6.42L6.31 6.50L6.15 6.48L5.98 6.41L5.81 6.36L5.66 6.40L5.52 6.51L5.40 6.64L5.26 6.73L5.11 6.76L4.96 6.79L4.82 6.87L4.71 7.04L4.60 7.25L4.49 7.44L4.36 7.54L4.21 7.54L4.05 7.52L3.91 7.55L3.78 7.64L3.66 7.78L3.54 7.90L3.40 7.95L3.26 7.97L3.12 8.01L3.00 8.14L2.91 8.36L2.83 8.61L2.74 8.80L2.63 8.95L2.52 9.10L2.43 9.29L2.36 9.58L2.31 9.92L2.27 10.27L2.20 10.54L2.10 10.72L1.99 10.85L1.89 10.98L1.79 11.16L1.70 11.34Z"/>',
      up: '<path d="m6 14 6-6 6 6"/>',
      down: '<path d="m6 10 6 6 6-6"/>',
      scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5A1.5 1.5 0 0 1 18.5 20H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9v6M10.6 9v6M13.4 9v6M16 9v6"/>',
      sync: '<path d="M20 12a8 8 0 0 1-13.6 5.7"/><path d="M4 12a8 8 0 0 1 13.6-5.7"/><path d="M4 5v4h4M20 19v-4h-4"/>',
      theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/>',
      speaker: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
      dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
      qrcode: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h.1"/>',
      /* 复制/再来一单：两张叠在一起的单据 */
      copy: '<rect x="8.5" y="8.5" width="10.5" height="10.5" rx="2"/><path d="M15.5 8.5V6.5A2 2 0 0 0 13.5 4.5h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
      /* 闪光灯：一道闪电，开灯/关灯用同一个图标配合颜色状态 */
      flash: '<path d="M13 3 5.5 13H11l-1 8 7.5-10H13z"/>',
      /* 翻转：中间一条虚线轴 + 左右两个箭头，一眼看出是把收款码翻给对面 */
      flip: '<path d="M12 4v16" stroke-dasharray="3 3"/><path d="m8.5 7.5-4 3.5 4 3.5"/><path d="m15.5 7.5 4 3.5-4 3.5"/>',
      /* 收款方式：两个对话气泡（微信）、钱包（支付宝）、纸币（现金）、银行卡（其他） */
      wechat: '<path d="M3.2 5.6h9.8a2.8 2.8 0 0 1 2.8 2.8v2.3a2.8 2.8 0 0 1-2.8 2.8H9.2L6.4 15.5v-2H3.2A2.8 2.8 0 0 1 .4 10.7V8.4A2.8 2.8 0 0 1 3.2 5.6z"/><path d="M8.8 13.4v.8a2.4 2.4 0 0 0 2.4 2.4h2.3l2.2 1.6v-1.6h1.1a2.4 2.4 0 0 0 2.4-2.4v-2a2.4 2.4 0 0 0-2.4-2.4h-2.6"/>',
      alipay: '<rect x="3" y="6" width="18" height="13" rx="2.4"/><path d="M3 10h18M15.2 14.5h4"/>',
      cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6.4 9.2v5.6M17.6 9.2v5.6"/>',
      card: '<rect x="3" y="5.5" width="18" height="13" rx="2.4"/><path d="M3 9.5h18M6.5 15h4M14 15h3.5"/>',
      /* 反馈/联系作者：信封，点开直接拉起系统邮件 */
      mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4.2 7 7.8 5.9L19.8 7"/>',
      /* 打赏：一只礼盒，和「交流答疑群」的人像图标区分开 */
      gift: '<rect x="4" y="9.4" width="16" height="10.6" rx="1.8"/><path d="M4 13.6h16M12 9.4V20"/><path d="M12 9.4C9.6 9.4 7.6 8.6 7.6 7S9.1 4.2 10.4 5c1.2.7 1.6 2.3 1.6 4.4 0-2.1.4-3.7 1.6-4.4 1.3-.8 2.8.1 2.8 1.7s-2 2.7-4.4 2.7z"/>'
    };
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("svg", {
        width: __props.size,
        height: __props.size,
        style: normalizeStyle({ width: __props.size + "px", height: __props.size + "px" }),
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
        innerHTML: PATHS[__props.name] || ""
      }, null, 12, _hoisted_1$2);
    };
  }
};
const brandMarkRaw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="83摊盈助手 Logo">\n  <path fill="#03C7B7" fill-rule="evenodd" d="M 175.8 446.2 L 178.0 448.4 L 181.5 453.4 L 184.0 458.3 L 185.1 462.7 L 185.1 464.1 L 283.1 464.1 L 283.7 460.2 L 286.7 453.4 L 288.3 450.9 L 293.0 445.9 L 180.7 445.9 L 180.4 446.2 L 177.4 446.2 L 177.1 445.9 L 176.3 446.2 L 176.0 445.9 Z M 314.2 444.6 L 309.0 445.7 L 305.1 447.6 L 304.3 447.3 L 302.1 448.7 L 301.6 449.5 L 301.0 449.5 L 296.3 454.2 L 294.7 456.9 L 294.7 458.0 L 293.6 459.1 L 293.8 460.0 L 293.0 460.2 L 293.3 461.4 L 292.5 461.6 L 291.6 464.4 L 291.4 468.0 L 291.9 468.5 L 291.9 471.8 L 292.5 474.6 L 295.5 481.2 L 296.9 482.8 L 296.6 483.6 L 297.4 484.5 L 298.0 484.5 L 299.9 486.4 L 302.7 488.3 L 303.5 489.7 L 306.8 491.4 L 312.0 493.0 L 318.6 493.3 L 318.9 492.7 L 320.3 493.0 L 325.0 491.6 L 325.2 490.8 L 326.3 491.1 L 326.6 490.3 L 328.8 488.9 L 329.9 488.9 L 330.7 487.5 L 332.1 487.2 L 334.9 484.5 L 335.7 482.8 L 336.5 482.3 L 337.6 480.6 L 340.1 474.8 L 340.9 470.7 L 340.9 466.0 L 340.4 462.7 L 339.8 461.1 L 339.0 460.5 L 339.3 459.4 L 338.2 458.6 L 337.6 457.5 L 337.9 456.7 L 336.5 454.5 L 335.7 454.2 L 333.2 451.4 L 333.2 450.9 L 332.4 450.6 L 332.4 450.1 L 331.6 449.2 L 330.7 449.5 L 328.5 447.9 L 325.2 446.2 L 321.9 445.1 L 318.3 444.6 Z M 151.5 444.6 L 147.4 445.1 L 143.0 446.5 L 141.1 447.6 L 140.2 447.3 L 138.0 448.7 L 137.2 449.8 L 136.7 449.8 L 135.6 450.9 L 135.6 451.4 L 132.0 454.5 L 130.6 456.4 L 130.9 457.2 L 129.5 459.4 L 128.1 463.0 L 127.6 465.5 L 127.6 471.8 L 128.7 476.5 L 130.6 480.1 L 130.3 480.9 L 131.7 481.7 L 131.4 482.5 L 133.4 484.7 L 133.9 484.7 L 134.5 485.8 L 136.4 487.8 L 141.1 490.8 L 145.2 492.5 L 147.7 493.0 L 153.5 493.3 L 155.9 493.0 L 156.5 492.2 L 159.5 491.6 L 161.7 490.5 L 162.5 490.8 L 163.6 489.4 L 165.3 488.3 L 166.4 488.3 L 167.5 487.0 L 168.1 487.0 L 168.9 486.1 L 169.4 485.0 L 170.0 485.0 L 171.4 483.6 L 172.5 480.9 L 173.6 480.3 L 175.8 475.7 L 176.6 472.6 L 176.9 467.4 L 175.8 461.4 L 173.6 456.7 L 171.9 454.2 L 170.5 453.1 L 170.3 452.3 L 167.8 449.8 L 162.8 446.5 L 161.7 446.8 L 158.1 445.4 Z M 176.3 390.9 L 176.9 390.9 L 177.7 391.7 L 178.5 391.7 L 179.1 392.5 L 182.4 393.4 L 185.7 393.4 L 185.9 393.1 L 187.0 393.4 L 190.1 393.4 L 190.3 393.1 L 191.2 393.4 L 192.8 393.1 L 193.9 393.4 L 194.8 393.1 L 195.6 393.4 L 207.4 393.4 L 207.7 393.1 L 209.3 393.4 L 209.9 393.1 L 225.3 393.4 L 226.1 393.1 L 226.7 393.4 L 228.9 392.8 L 235.8 392.8 L 238.0 393.4 L 238.2 393.1 L 240.7 393.4 L 242.9 393.1 L 244.0 393.4 L 282.6 393.4 L 282.8 392.8 L 287.0 392.3 L 287.2 391.7 L 285.6 392.3 L 278.2 392.3 L 277.9 392.8 L 274.0 392.8 L 273.8 392.5 L 273.5 392.8 L 265.2 392.8 L 264.9 392.3 L 187.3 392.3 L 187.0 392.5 L 185.9 392.3 L 184.6 392.5 L 180.4 392.0 L 178.8 391.4 L 176.9 390.1 Z M 175.8 367.5 L 176.9 367.2 L 177.7 366.1 L 179.1 366.1 L 180.4 365.3 L 183.2 365.0 L 280.4 365.0 L 280.6 364.7 L 282.0 365.0 L 283.7 364.7 L 283.9 365.0 L 285.0 364.7 L 282.3 364.5 L 182.9 364.5 L 179.3 365.3 L 176.6 366.7 Z M 457.6 254.1 L 455.4 250.2 L 449.7 246.1 L 446.6 245.0 L 441.1 244.7 L 440.8 245.0 L 401.8 245.0 L 397.1 245.8 L 391.8 247.7 L 390.7 247.5 L 387.2 249.4 L 386.6 250.5 L 385.8 250.2 L 381.4 253.2 L 374.8 259.3 L 370.4 264.8 L 369.5 266.2 L 369.8 267.0 L 369.3 267.8 L 368.2 268.4 L 365.1 274.4 L 365.4 275.3 L 364.6 275.5 L 362.4 280.8 L 358.3 292.3 L 358.5 293.7 L 357.7 294.3 L 357.2 295.6 L 357.4 296.2 L 357.2 297.8 L 356.3 298.1 L 354.1 304.2 L 354.4 305.5 L 353.6 305.8 L 353.3 306.4 L 353.0 309.7 L 345.9 329.2 L 335.1 360.3 L 334.3 360.6 L 334.6 361.2 L 334.3 362.5 L 333.5 362.8 L 333.2 363.6 L 333.5 365.3 L 330.7 373.3 L 329.9 374.6 L 329.9 375.5 L 329.4 376.3 L 328.8 378.8 L 322.5 396.9 L 321.9 397.8 L 321.4 397.8 L 320.6 399.7 L 320.8 401.1 L 319.2 404.6 L 318.1 405.2 L 317.5 406.0 L 317.8 406.3 L 317.5 407.4 L 314.8 410.4 L 311.5 412.6 L 306.5 414.3 L 191.2 414.3 L 190.9 414.6 L 190.1 414.3 L 162.3 414.3 L 162.0 414.6 L 156.5 414.6 L 152.1 414.0 L 149.1 412.9 L 144.7 410.2 L 144.7 409.3 L 141.9 406.6 L 141.4 406.6 L 140.5 405.7 L 140.8 404.9 L 140.0 403.5 L 138.9 403.0 L 139.1 402.2 L 138.9 401.3 L 137.2 399.7 L 134.5 392.8 L 134.7 391.4 L 134.2 390.3 L 133.4 390.1 L 132.8 388.7 L 133.1 387.6 L 131.7 384.0 L 130.9 383.7 L 131.2 382.9 L 130.9 382.1 L 130.1 381.8 L 129.8 381.0 L 130.1 379.9 L 129.8 379.3 L 129.0 379.0 L 125.7 370.5 L 125.9 369.7 L 125.7 368.6 L 122.9 362.5 L 120.2 355.1 L 119.3 354.8 L 119.6 353.7 L 117.1 347.7 L 116.3 347.4 L 116.6 346.3 L 113.0 337.5 L 112.2 337.2 L 109.7 331.1 L 110.0 329.8 L 109.4 328.7 L 108.6 328.4 L 108.9 327.3 L 103.9 316.0 L 102.5 314.6 L 101.7 314.6 L 101.4 315.2 L 79.7 315.2 L 79.1 316.0 L 80.2 316.6 L 81.6 319.9 L 81.3 321.2 L 84.4 328.4 L 84.9 328.4 L 85.5 329.2 L 85.2 330.6 L 86.3 333.1 L 86.8 333.1 L 87.4 333.9 L 87.1 335.3 L 87.7 336.7 L 88.5 336.9 L 89.9 340.8 L 91.8 344.6 L 94.0 351.0 L 98.4 360.9 L 99.5 364.5 L 104.5 376.3 L 104.2 377.7 L 105.3 380.4 L 106.4 381.2 L 106.7 382.1 L 106.4 382.9 L 107.2 383.4 L 106.9 384.3 L 107.2 385.1 L 108.0 385.4 L 110.5 391.4 L 110.2 392.8 L 110.8 393.9 L 111.3 393.9 L 111.9 394.7 L 111.6 396.1 L 113.0 397.5 L 114.4 401.1 L 114.1 402.2 L 114.9 402.4 L 117.1 408.2 L 118.8 411.5 L 118.5 412.6 L 120.7 416.8 L 126.5 423.6 L 130.3 426.9 L 135.3 430.2 L 136.1 430.5 L 136.9 430.2 L 137.2 431.1 L 140.5 432.4 L 148.8 434.1 L 311.7 434.1 L 312.0 433.8 L 315.3 433.8 L 320.3 432.4 L 320.6 431.6 L 323.0 430.5 L 323.9 430.8 L 324.1 430.0 L 326.3 428.9 L 330.7 425.6 L 333.8 422.5 L 336.0 419.8 L 336.8 419.5 L 337.6 418.1 L 337.6 417.0 L 338.4 416.8 L 338.4 415.7 L 340.4 412.1 L 341.2 411.8 L 342.0 409.9 L 341.7 408.8 L 342.6 408.5 L 343.7 405.7 L 343.7 404.9 L 345.9 399.7 L 345.6 398.3 L 347.5 392.8 L 348.4 392.5 L 348.6 391.7 L 348.4 390.6 L 349.2 390.1 L 352.2 380.7 L 357.4 366.9 L 358.3 363.6 L 358.8 362.8 L 358.5 361.7 L 359.6 360.6 L 361.3 355.1 L 362.1 353.7 L 362.1 352.9 L 363.5 349.6 L 363.2 348.2 L 363.8 347.4 L 364.3 347.4 L 365.1 344.9 L 364.9 343.5 L 365.7 343.3 L 365.4 342.2 L 366.2 341.9 L 366.0 340.5 L 366.2 339.7 L 367.1 339.1 L 366.8 338.9 L 367.1 337.2 L 368.4 333.6 L 369.5 332.5 L 371.2 327.0 L 372.9 323.2 L 372.9 322.3 L 375.6 315.2 L 375.3 314.1 L 376.4 311.6 L 376.4 310.8 L 377.3 310.5 L 378.9 305.5 L 379.5 305.0 L 379.5 304.2 L 381.7 298.4 L 381.4 296.7 L 381.9 295.9 L 382.5 295.9 L 383.0 294.5 L 382.8 293.2 L 383.3 291.5 L 384.1 291.2 L 384.4 290.4 L 384.1 289.3 L 384.7 287.7 L 385.5 287.4 L 386.6 284.1 L 388.5 280.5 L 388.3 279.7 L 389.1 279.4 L 389.6 278.6 L 389.6 277.5 L 390.7 276.9 L 391.8 274.7 L 392.4 274.7 L 394.3 272.5 L 394.9 272.5 L 397.6 270.0 L 402.6 268.1 L 405.3 267.6 L 429.8 267.6 L 431.5 268.4 L 433.1 270.0 L 434.2 272.2 L 434.2 323.7 L 435.1 327.0 L 436.7 330.0 L 439.7 333.1 L 441.7 334.2 L 443.0 333.9 L 443.3 334.7 L 447.7 335.0 L 449.9 334.5 L 452.1 333.4 L 452.4 332.8 L 453.0 332.8 L 453.5 331.7 L 455.2 330.0 L 456.0 329.8 L 457.6 327.0 L 458.7 322.9 L 458.7 313.3 L 458.5 313.0 L 458.7 312.2 L 458.5 311.9 L 458.5 261.2 L 458.7 261.0 L 458.5 259.3 L 458.7 259.0 Z M 252.0 59.5 L 249.5 60.6 L 248.2 61.7 L 247.3 61.4 L 246.5 62.2 L 246.5 63.0 L 245.4 63.9 L 244.0 65.8 L 242.6 68.5 L 242.4 69.9 L 241.5 70.2 L 241.5 71.0 L 241.8 71.3 L 241.8 75.7 L 242.4 77.1 L 242.1 78.5 L 242.9 78.7 L 243.5 81.2 L 247.3 85.6 L 252.6 88.4 L 255.9 88.9 L 269.9 88.9 L 270.2 88.6 L 271.0 88.9 L 271.3 88.6 L 367.1 88.9 L 367.9 89.5 L 367.9 90.0 L 366.5 91.4 L 366.5 91.9 L 363.2 95.0 L 363.2 95.5 L 362.4 95.8 L 360.7 97.4 L 360.5 98.3 L 359.6 98.3 L 359.6 98.8 L 358.8 99.1 L 355.5 102.4 L 355.0 103.5 L 354.1 103.5 L 350.0 107.6 L 350.0 108.2 L 348.4 109.8 L 347.5 109.8 L 345.3 112.0 L 345.0 112.9 L 344.2 112.9 L 342.3 114.8 L 342.0 115.6 L 341.2 115.6 L 333.2 123.6 L 332.7 123.6 L 329.6 126.9 L 328.8 127.2 L 324.7 131.3 L 324.1 132.4 L 323.0 132.7 L 320.8 135.2 L 320.3 135.2 L 315.0 140.9 L 314.2 140.9 L 312.6 142.6 L 312.0 143.7 L 311.2 143.7 L 307.9 147.5 L 307.1 147.5 L 299.6 154.7 L 299.4 155.5 L 298.5 155.5 L 295.8 158.6 L 295.2 158.6 L 292.2 161.9 L 291.4 162.1 L 288.6 164.9 L 289.4 165.7 L 290.8 166.3 L 291.1 166.8 L 291.6 166.8 L 298.3 173.7 L 302.1 179.2 L 303.2 181.7 L 303.5 180.9 L 305.4 179.8 L 306.2 180.0 L 307.3 179.5 L 307.9 178.4 L 309.0 177.8 L 309.8 178.1 L 310.4 177.8 L 310.6 177.0 L 314.5 175.6 L 316.1 175.9 L 320.8 174.8 L 332.1 174.5 L 332.4 175.3 L 334.6 175.6 L 336.8 176.4 L 338.7 176.2 L 340.9 177.0 L 341.2 177.8 L 343.7 178.9 L 344.8 178.6 L 347.0 179.8 L 347.8 181.1 L 350.8 182.8 L 354.1 185.5 L 355.0 185.3 L 359.4 189.4 L 359.1 190.2 L 361.3 192.1 L 361.8 193.5 L 363.8 194.9 L 364.3 195.7 L 364.0 196.5 L 365.1 197.1 L 364.9 197.9 L 367.3 202.6 L 368.4 206.2 L 369.3 206.5 L 370.4 210.3 L 370.1 213.1 L 370.6 215.5 L 370.6 219.4 L 371.5 219.7 L 371.2 225.2 L 370.4 225.7 L 370.4 227.4 L 369.8 229.3 L 370.1 231.8 L 369.3 234.5 L 368.4 234.8 L 368.2 235.6 L 368.4 237.0 L 367.1 240.9 L 364.9 245.3 L 363.8 245.8 L 364.0 246.6 L 363.2 246.9 L 361.6 249.7 L 361.8 250.5 L 361.0 251.9 L 359.1 253.2 L 355.0 258.2 L 355.0 258.8 L 353.0 260.1 L 350.0 263.7 L 345.3 267.0 L 344.2 267.0 L 340.9 268.9 L 340.6 269.8 L 338.7 270.9 L 333.5 273.1 L 328.8 274.4 L 318.6 275.8 L 310.6 275.5 L 303.5 274.2 L 296.6 271.7 L 289.4 267.8 L 286.4 265.6 L 285.0 264.3 L 284.8 263.4 L 283.4 263.2 L 278.4 258.2 L 278.7 257.4 L 275.4 253.0 L 274.0 252.1 L 274.3 251.3 L 272.1 248.0 L 269.9 243.3 L 269.1 243.1 L 266.3 240.0 L 262.7 238.1 L 260.0 237.6 L 256.1 237.8 L 252.8 238.9 L 250.6 240.3 L 247.1 243.6 L 246.0 245.3 L 245.1 245.5 L 245.4 246.4 L 244.6 248.0 L 243.8 248.3 L 243.5 248.8 L 243.8 249.9 L 242.9 250.2 L 242.4 252.1 L 242.6 252.7 L 242.4 254.6 L 242.6 257.9 L 243.5 259.9 L 243.2 261.0 L 243.5 261.8 L 244.3 262.1 L 244.6 262.6 L 244.3 263.4 L 246.8 267.8 L 252.6 275.5 L 260.0 282.2 L 260.0 283.0 L 261.4 284.4 L 262.2 284.1 L 265.2 286.6 L 266.9 288.8 L 274.9 294.0 L 276.0 293.7 L 276.8 295.1 L 284.8 298.9 L 286.1 298.7 L 286.4 299.5 L 292.5 301.7 L 293.6 302.0 L 295.5 301.7 L 295.8 302.5 L 307.6 304.4 L 312.0 304.2 L 312.3 304.7 L 318.9 304.7 L 319.2 304.4 L 323.3 304.4 L 328.3 303.9 L 337.3 302.0 L 345.9 299.2 L 347.8 298.1 L 349.2 293.2 L 355.0 278.3 L 354.7 277.2 L 355.5 276.9 L 356.1 275.5 L 355.8 275.0 L 356.1 273.6 L 356.9 273.3 L 356.6 272.5 L 357.4 272.2 L 362.1 262.9 L 362.7 262.6 L 363.2 261.2 L 364.3 260.1 L 364.3 259.3 L 365.1 259.0 L 365.4 258.2 L 366.5 257.4 L 366.5 256.6 L 367.6 256.0 L 368.7 254.9 L 368.7 254.3 L 373.7 249.4 L 374.2 249.4 L 375.6 247.7 L 376.2 247.7 L 376.7 246.9 L 377.3 246.9 L 378.6 245.5 L 380.0 245.0 L 380.6 243.9 L 381.7 243.9 L 381.7 243.3 L 385.0 241.4 L 386.3 241.4 L 388.5 239.8 L 389.4 240.0 L 390.5 239.8 L 391.0 238.9 L 392.1 239.2 L 393.2 238.7 L 400.1 237.6 L 405.1 237.6 L 405.9 235.6 L 407.3 227.9 L 407.5 221.6 L 407.8 221.3 L 407.8 215.0 L 407.3 214.4 L 407.5 211.1 L 407.0 206.2 L 405.3 198.7 L 403.1 192.1 L 397.6 180.9 L 396.2 180.0 L 396.5 179.2 L 395.4 177.5 L 394.6 177.3 L 393.2 175.6 L 393.5 174.8 L 392.7 173.7 L 391.6 173.1 L 389.9 171.5 L 389.9 170.4 L 388.0 168.5 L 386.9 168.2 L 381.1 162.7 L 376.7 159.4 L 375.6 157.7 L 373.7 156.4 L 372.9 156.6 L 367.1 153.0 L 360.2 150.0 L 359.9 149.2 L 356.3 148.1 L 355.5 147.3 L 355.5 146.7 L 359.4 142.9 L 359.9 141.8 L 360.7 141.8 L 367.9 134.3 L 368.4 134.3 L 375.9 126.9 L 376.4 125.8 L 377.5 125.2 L 378.1 124.1 L 378.9 124.1 L 387.7 115.1 L 388.3 115.1 L 399.8 103.5 L 403.1 99.1 L 404.2 95.2 L 404.2 90.3 L 404.5 90.0 L 404.5 76.8 L 404.2 76.5 L 404.2 72.9 L 403.4 70.2 L 400.9 65.5 L 399.8 65.0 L 399.8 64.1 L 398.2 62.5 L 396.8 62.2 L 396.0 60.8 L 393.5 59.5 L 392.1 59.7 L 389.6 58.9 L 254.5 58.9 Z M 161.4 20.1 L 153.5 19.0 L 148.8 19.0 L 148.5 18.7 L 141.9 18.7 L 141.6 19.0 L 137.5 19.0 L 132.5 19.5 L 118.5 22.6 L 109.4 25.9 L 101.2 30.3 L 100.3 30.0 L 99.8 30.3 L 99.0 31.7 L 95.9 33.6 L 95.1 33.3 L 94.6 34.4 L 92.1 36.3 L 91.3 36.1 L 89.3 37.7 L 89.3 38.5 L 86.6 40.7 L 79.1 48.2 L 73.6 55.3 L 69.5 61.9 L 66.8 67.4 L 65.9 69.9 L 65.4 70.5 L 65.4 71.3 L 63.2 76.8 L 61.8 83.4 L 61.0 84.0 L 61.2 86.7 L 60.7 88.9 L 60.7 91.4 L 60.4 92.2 L 59.9 92.5 L 59.9 96.6 L 60.4 96.9 L 60.7 105.2 L 61.8 111.8 L 62.9 115.6 L 62.6 117.3 L 63.2 119.2 L 64.0 119.5 L 63.7 120.8 L 64.3 122.5 L 65.7 123.9 L 67.9 129.4 L 68.4 129.9 L 68.7 132.1 L 70.1 134.3 L 71.2 134.9 L 71.2 136.3 L 72.8 139.0 L 74.2 139.8 L 73.9 140.7 L 74.5 141.5 L 75.6 142.3 L 75.6 142.9 L 79.1 147.3 L 85.7 153.9 L 86.6 153.9 L 86.8 154.7 L 89.9 157.2 L 89.9 157.7 L 84.6 161.3 L 81.9 163.8 L 81.1 164.1 L 80.0 165.2 L 80.0 165.7 L 76.9 168.7 L 76.1 168.7 L 75.6 169.3 L 75.6 170.1 L 72.3 173.4 L 68.1 178.6 L 64.6 184.2 L 59.9 192.7 L 56.3 202.3 L 54.4 210.9 L 53.5 216.6 L 53.3 230.7 L 55.7 244.4 L 56.6 245.0 L 57.1 246.6 L 56.8 248.0 L 57.7 248.6 L 57.4 249.7 L 58.2 249.9 L 57.9 251.0 L 63.2 263.2 L 64.0 263.4 L 63.7 264.3 L 64.0 264.8 L 65.1 265.4 L 64.8 266.2 L 65.1 266.7 L 66.5 267.6 L 69.2 272.2 L 72.5 276.4 L 72.3 277.2 L 75.0 279.9 L 75.0 280.5 L 84.4 289.6 L 87.9 292.3 L 89.0 292.3 L 90.2 294.0 L 93.2 296.2 L 99.5 299.8 L 100.3 299.5 L 100.6 300.3 L 107.2 302.8 L 112.7 303.9 L 115.8 303.9 L 116.0 303.6 L 116.9 303.9 L 160.6 303.9 L 160.9 303.6 L 163.6 303.6 L 169.7 302.5 L 179.1 299.8 L 179.3 298.9 L 181.5 298.1 L 182.6 298.4 L 189.5 295.1 L 189.8 294.3 L 191.4 293.2 L 192.3 293.4 L 195.9 291.2 L 196.1 290.7 L 196.7 290.7 L 197.2 289.6 L 198.3 289.6 L 199.2 289.0 L 199.7 287.9 L 201.6 286.3 L 202.7 286.3 L 203.3 285.2 L 204.4 284.9 L 206.6 282.2 L 207.4 282.2 L 207.4 281.6 L 214.8 274.7 L 220.4 267.6 L 222.6 264.3 L 222.6 263.4 L 223.1 263.2 L 223.1 262.1 L 223.9 261.8 L 223.9 260.4 L 224.8 259.0 L 225.9 258.5 L 229.4 250.8 L 229.2 249.7 L 230.0 249.4 L 231.9 244.2 L 231.6 242.8 L 232.2 240.9 L 233.0 240.3 L 233.6 238.1 L 233.3 236.2 L 234.1 233.2 L 234.1 231.8 L 234.9 231.5 L 235.2 229.8 L 234.9 227.4 L 235.5 227.1 L 235.5 224.3 L 235.8 224.1 L 235.8 213.3 L 235.2 208.1 L 234.1 203.4 L 233.0 205.1 L 231.9 205.4 L 231.1 206.5 L 230.5 206.5 L 228.3 208.7 L 227.8 208.7 L 227.2 209.8 L 226.4 209.8 L 225.3 210.6 L 224.5 212.0 L 223.7 212.0 L 222.8 213.3 L 222.0 213.3 L 221.2 214.4 L 220.6 214.4 L 220.1 215.5 L 219.0 215.8 L 218.2 217.2 L 217.3 217.2 L 216.2 218.8 L 215.4 218.8 L 212.9 221.3 L 212.4 221.3 L 210.2 223.5 L 209.6 223.5 L 208.5 224.9 L 208.0 224.9 L 206.9 226.3 L 206.3 226.3 L 201.6 230.1 L 200.8 231.5 L 200.0 231.5 L 198.9 232.6 L 198.3 233.7 L 198.6 235.1 L 198.1 235.4 L 197.5 237.8 L 197.8 239.8 L 197.0 240.0 L 197.2 241.7 L 193.7 249.9 L 189.0 257.1 L 182.6 263.7 L 175.2 269.2 L 169.7 272.2 L 161.7 275.0 L 153.2 276.6 L 141.1 276.6 L 131.7 275.3 L 124.3 272.8 L 116.6 268.7 L 112.2 265.4 L 112.2 264.8 L 111.1 264.3 L 110.2 263.2 L 109.7 263.2 L 107.5 260.7 L 106.7 260.7 L 102.3 256.0 L 102.5 255.2 L 100.3 253.5 L 97.6 249.7 L 97.9 248.6 L 95.4 244.2 L 94.6 243.9 L 94.8 242.8 L 93.5 239.5 L 92.6 239.2 L 92.9 238.1 L 91.5 233.7 L 90.2 225.4 L 90.2 216.9 L 90.7 213.1 L 92.6 206.2 L 95.1 200.7 L 100.9 192.4 L 105.0 188.3 L 105.6 187.2 L 106.4 187.2 L 108.6 185.0 L 109.1 185.0 L 109.7 184.2 L 110.2 184.2 L 112.7 182.5 L 113.0 181.7 L 114.9 180.3 L 119.3 178.1 L 120.4 178.4 L 124.0 176.7 L 129.5 175.3 L 129.8 174.5 L 132.8 174.0 L 134.7 174.2 L 146.3 174.0 L 152.9 174.8 L 157.6 176.2 L 159.5 175.9 L 160.9 176.4 L 161.2 177.3 L 163.6 178.1 L 169.7 181.4 L 170.0 181.1 L 171.1 181.4 L 172.5 182.5 L 172.7 183.3 L 173.8 183.3 L 174.9 184.2 L 176.3 186.1 L 181.0 190.2 L 182.1 190.8 L 182.1 191.6 L 185.7 196.0 L 187.0 196.8 L 187.0 197.4 L 187.0 196.8 L 189.0 195.2 L 189.8 195.2 L 190.6 193.8 L 191.4 193.8 L 192.0 193.0 L 192.8 192.7 L 194.8 190.5 L 195.3 190.5 L 196.1 189.4 L 196.7 189.4 L 198.1 187.7 L 198.6 187.7 L 199.7 186.4 L 201.9 185.0 L 202.7 183.9 L 203.3 183.9 L 204.7 182.2 L 205.2 182.2 L 206.0 180.9 L 206.9 180.9 L 207.4 179.8 L 208.5 179.5 L 209.6 178.1 L 210.2 178.1 L 211.3 176.7 L 212.9 175.9 L 215.7 173.1 L 215.7 172.6 L 215.1 172.6 L 208.2 166.0 L 202.7 161.9 L 201.6 160.2 L 194.8 156.4 L 194.5 155.3 L 197.8 153.0 L 198.9 151.4 L 200.3 151.1 L 200.8 150.0 L 203.6 147.3 L 205.2 146.4 L 205.2 145.9 L 206.9 144.2 L 207.4 144.2 L 208.0 143.1 L 208.5 143.1 L 209.3 142.3 L 209.3 141.5 L 211.0 140.4 L 211.3 139.0 L 212.4 138.5 L 212.6 137.4 L 213.5 137.1 L 213.5 136.5 L 214.3 136.0 L 214.3 134.9 L 215.1 134.1 L 215.7 134.1 L 215.7 133.0 L 216.8 132.4 L 217.0 130.8 L 218.2 130.2 L 222.3 121.9 L 222.6 119.2 L 223.7 118.1 L 223.9 117.3 L 223.7 116.2 L 224.5 115.9 L 224.2 114.2 L 224.5 113.4 L 225.3 112.9 L 227.0 104.6 L 226.7 102.7 L 227.2 102.4 L 227.5 90.3 L 225.9 78.5 L 223.1 69.1 L 220.1 62.2 L 219.3 61.9 L 219.5 61.1 L 217.0 56.4 L 215.7 55.6 L 215.9 54.8 L 214.8 53.1 L 214.0 52.6 L 213.7 51.5 L 212.4 49.8 L 211.8 49.8 L 208.0 45.4 L 208.0 44.6 L 207.4 44.6 L 201.1 38.5 L 201.1 38.0 L 198.3 35.5 L 197.5 35.8 L 195.9 33.6 L 195.0 33.9 L 194.2 33.0 L 194.2 32.5 L 193.1 31.7 L 192.3 31.9 L 186.5 28.4 L 180.7 25.6 L 171.1 22.3 Z M 136.1 48.7 L 141.4 48.2 L 148.0 48.2 L 154.3 49.0 L 156.2 49.5 L 156.5 50.4 L 157.6 50.6 L 159.5 50.4 L 160.3 50.9 L 160.3 51.5 L 162.5 52.3 L 163.6 52.0 L 169.4 54.8 L 175.8 59.5 L 180.7 64.4 L 184.6 69.9 L 184.6 71.0 L 185.4 71.3 L 186.2 72.7 L 185.9 73.5 L 186.5 74.6 L 187.3 74.9 L 190.1 82.9 L 189.8 85.3 L 190.6 90.0 L 190.6 93.6 L 191.2 93.9 L 190.9 99.1 L 190.1 99.4 L 189.8 101.3 L 190.1 103.8 L 188.4 109.6 L 184.0 118.6 L 182.9 120.3 L 180.4 122.2 L 180.4 123.3 L 174.9 129.1 L 170.8 132.4 L 163.9 136.3 L 155.4 139.3 L 150.4 140.1 L 139.4 140.1 L 130.9 138.5 L 121.8 134.6 L 116.6 131.3 L 114.9 129.1 L 114.1 128.8 L 112.4 126.9 L 111.3 126.9 L 108.0 123.6 L 106.9 121.9 L 106.9 121.1 L 104.2 118.1 L 104.2 117.5 L 102.0 114.2 L 99.0 107.1 L 98.1 106.8 L 98.4 105.2 L 96.8 98.0 L 96.5 89.7 L 97.6 83.7 L 99.5 78.2 L 99.2 77.4 L 100.1 76.8 L 99.8 76.0 L 100.6 75.4 L 101.2 74.3 L 100.9 74.0 L 101.2 72.9 L 102.3 72.4 L 102.3 71.8 L 103.6 70.5 L 105.3 68.0 L 105.3 67.4 L 106.9 66.1 L 106.7 65.2 L 109.7 62.2 L 110.5 62.2 L 110.5 61.7 L 111.6 60.6 L 112.4 60.6 L 114.6 58.4 L 116.9 57.3 L 117.7 55.9 L 124.0 52.6 L 125.1 52.9 L 129.5 50.9 L 131.2 50.6 L 131.4 49.8 Z"/>\n  <path fill="#F6EF03" fill-rule="evenodd" d="M 171.9 332.8 L 172.2 335.0 L 173.0 336.9 L 175.2 340.2 L 178.8 343.3 L 182.1 344.4 L 219.8 344.4 L 220.1 344.6 L 220.4 344.4 L 249.3 344.4 L 249.5 344.6 L 250.4 344.4 L 258.3 344.4 L 258.9 344.6 L 259.2 344.4 L 285.0 344.4 L 287.5 343.8 L 291.1 341.9 L 293.3 339.4 L 295.2 335.0 L 295.5 332.0 L 294.4 327.6 L 292.5 324.5 L 290.0 322.1 L 287.8 321.0 L 284.8 320.1 L 184.0 320.1 L 180.7 320.7 L 178.5 321.8 L 174.4 325.6 L 172.7 328.7 Z M 292.2 182.0 L 291.4 181.7 L 289.2 178.4 L 282.0 172.9 L 281.5 172.9 L 277.3 170.1 L 273.2 168.5 L 269.4 166.3 L 264.1 164.3 L 257.5 163.0 L 249.8 163.0 L 244.9 164.1 L 239.1 166.3 L 236.3 167.6 L 235.5 168.5 L 234.9 168.5 L 232.5 170.4 L 231.9 170.4 L 227.2 174.0 L 226.4 173.7 L 226.4 174.5 L 223.4 177.3 L 222.6 177.5 L 219.5 180.3 L 218.7 180.6 L 213.5 185.3 L 205.5 191.3 L 204.7 192.4 L 203.8 192.7 L 197.2 197.9 L 195.0 200.1 L 189.2 204.5 L 186.2 207.6 L 181.3 211.4 L 180.7 212.2 L 178.5 213.9 L 178.0 213.9 L 175.2 216.6 L 172.7 218.3 L 170.5 220.5 L 169.4 221.0 L 154.6 233.4 L 152.4 234.8 L 149.3 235.9 L 138.9 235.6 L 136.9 236.2 L 134.5 237.6 L 130.6 241.4 L 129.5 244.2 L 129.2 248.8 L 130.6 252.4 L 133.9 256.3 L 135.8 257.7 L 138.0 258.5 L 141.1 259.0 L 150.7 259.0 L 153.2 258.8 L 156.8 257.7 L 158.1 256.6 L 159.8 256.0 L 160.1 255.4 L 161.7 255.2 L 162.0 254.1 L 168.6 249.4 L 169.2 248.6 L 175.2 243.9 L 175.8 243.1 L 176.3 243.1 L 176.9 242.2 L 179.1 240.9 L 185.1 235.6 L 187.3 234.8 L 189.0 232.3 L 190.6 232.1 L 191.7 230.7 L 192.6 230.4 L 196.1 227.4 L 197.8 225.4 L 198.3 225.4 L 200.0 223.2 L 200.8 223.2 L 201.1 222.7 L 202.7 221.9 L 206.6 218.3 L 207.1 218.3 L 208.8 216.1 L 209.6 216.1 L 209.9 215.5 L 210.4 215.5 L 211.0 214.2 L 212.1 213.3 L 212.9 213.3 L 213.2 212.2 L 214.3 212.2 L 218.2 208.7 L 218.7 208.7 L 219.8 207.6 L 220.1 206.7 L 220.9 206.7 L 221.5 205.9 L 222.0 205.9 L 221.7 205.6 L 222.0 204.8 L 222.8 205.1 L 224.5 202.9 L 225.3 202.3 L 226.1 202.3 L 226.4 201.5 L 227.2 201.5 L 230.3 199.0 L 232.7 196.0 L 235.5 193.8 L 236.3 194.1 L 237.4 192.4 L 238.2 192.4 L 238.5 191.9 L 239.1 191.9 L 243.8 188.3 L 246.0 187.2 L 249.8 186.1 L 257.0 185.8 L 261.9 188.0 L 272.9 196.8 L 276.0 198.7 L 277.3 199.0 L 277.6 199.8 L 279.8 200.4 L 282.6 200.4 L 284.5 199.8 L 284.8 199.0 L 287.5 197.6 L 289.2 196.3 L 290.3 194.6 L 291.1 194.6 L 291.9 193.5 L 291.6 192.4 L 292.5 192.1 L 292.7 191.6 L 292.5 189.9 L 293.3 189.4 L 293.3 185.5 L 292.5 184.7 L 291.9 182.8 Z"/>\n  <rect x="175.8" y="364.5" width="111.4" height="28.9" rx="14.4" fill="none" stroke="#03C7B7" stroke-width="3.6"/>\n  <rect x="168.6" y="445.9" width="129.1" height="22.1" rx="3" fill="#03C7B7"/>\n  <circle cx="152.1" cy="468.8" r="24.8" fill="#03C7B7"/>\n  <circle cx="316.1" cy="468.8" r="24.8" fill="#03C7B7"/>\n</svg>\n';
const _export_sfc = (sfc, props2) => {
  const target = sfc.__vccOpts || sfc;
  for (const [key, val] of props2) {
    target[key] = val;
  }
  return target;
};
const _hoisted_1$1 = ["innerHTML"];
const _hoisted_2$1 = {
  key: 0,
  class: "brand-text"
};
const _hoisted_3$1 = { key: 0 };
const _sfc_main$1 = {
  __name: "BrandMark",
  props: {
    /** 图形边长（px），默认 28 */
    size: { type: Number, default: 28 },
    /** 是否连着显示「83摊盈助手」文字标 */
    word: { type: Boolean, default: false },
    /** 文字标下面的小字（slogan） */
    tagline: { type: String, default: "" }
  },
  setup(__props) {
    const SVG = brandMarkRaw.replace(/^\s*<\?xml[\s\S]*?\?>/, "").replace(/width="512"\s+height="512"/, "").replace(/#03C7B7/g, "var(--jade)").replace(/#F6EF03/g, "var(--brand-yellow)");
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("span", {
        class: normalizeClass(["brand-mark", { "with-word": __props.word }]),
        style: { color: "var(--jade)" }
      }, [
        createBaseVNode("span", {
          class: "brand-img",
          style: normalizeStyle({ width: __props.size + "px", height: __props.size + "px" }),
          role: "img",
          "aria-label": "83摊盈助手",
          innerHTML: unref(SVG)
        }, null, 12, _hoisted_1$1),
        __props.word ? (openBlock(), createElementBlock("span", _hoisted_2$1, [
          _cache[0] || (_cache[0] = createBaseVNode("b", null, "83摊盈助手", -1)),
          __props.tagline ? (openBlock(), createElementBlock("span", _hoisted_3$1, toDisplayString(__props.tagline), 1)) : createCommentVNode("", true)
        ])) : createCommentVNode("", true)
      ], 2);
    };
  }
};
const BrandMark = /* @__PURE__ */ _export_sfc(_sfc_main$1, [["__scopeId", "data-v-fd01ed94"]]);
const IMG_HOST = {
  endpoint: "https://img.scdn.io/api/v1.php",
  cdn: "esaimg.cdn1.vip",
  /* 单张允许的等待上限：手机弱网下 20 秒还没动静就当失败，别把编辑表单卡死 */
  timeout: 2e4,
  /* 两次上传的最小间隔（ms）。官方短窗口是 5 秒 5 次，1s 间隔既合规又不至于太慢 */
  gap: 1e3
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chain = Promise.resolve();
let lastAt = 0;
function enqueue(task) {
  const run = async () => {
    const wait = Math.max(0, IMG_HOST.gap - (Date.now() - lastAt));
    if (wait) await sleep(wait);
    lastAt = Date.now();
    return task();
  };
  const next = chain.then(run, run);
  chain = next.catch(() => {
  });
  return next;
}
function compressImageFile(file, max = 600, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read-failed"));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("image-load-failed"));
      img.onload = () => {
        try {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.round(img.width * scale));
          cv.height = Math.max(1, Math.round(img.height * scale));
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          const dataUrl = cv.toDataURL("image/jpeg", quality);
          cv.toBlob((blob) => {
            if (!blob) {
              reject(new Error("blob-failed"));
              return;
            }
            resolve({ dataUrl, blob, width: cv.width, height: cv.height });
          }, "image/jpeg", quality);
        } catch (e) {
          reject(e);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
function uploadToImgHost(blobOrFile) {
  return enqueue(async () => {
    const fd = new FormData();
    const name2 = "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
    fd.append("image", blobOrFile, blobOrFile.name || name2);
    fd.append("storage_destination", "local");
    fd.append("cdn_domain", IMG_HOST.cdn);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), IMG_HOST.timeout);
    try {
      const res = await fetch(IMG_HOST.endpoint, { method: "POST", body: fd, signal: ctl.signal });
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (e) {
      }
      if (!res.ok || !json || json.success !== true || !(json.url || json.data && json.data.url)) {
        const msg = json && (json.message || json.error) || "HTTP " + res.status;
        throw new Error(msg);
      }
      return json.url || json.data.url;
    } finally {
      clearTimeout(timer);
    }
  });
}
function dataUrlToBlob(dataUrl) {
  return new Promise((resolve, reject) => {
    try {
      const comma = dataUrl.indexOf(",");
      const head = dataUrl.slice(0, comma);
      const body = dataUrl.slice(comma + 1);
      const mime = (head.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
      let bytes;
      if (/;base64/i.test(head)) {
        const bin = atob(body);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        bytes = arr;
      } else {
        const txt = decodeURIComponent(body);
        const arr = new Uint8Array(txt.length);
        for (let i = 0; i < txt.length; i++) arr[i] = txt.charCodeAt(i);
        bytes = arr;
      }
      resolve(new Blob([bytes], { type: mime }));
    } catch (e) {
      reject(e);
    }
  });
}
const IMP_COLS = [
  "商品名称",
  "售价",
  "商品成本",
  "其他成本",
  "库存",
  "分类",
  "条形码",
  "追溯码",
  "单位",
  "步长",
  "低库存阈值",
  "商品描述",
  "图片链接",
  "分装来源",
  "每卷可拆"
];
const FIELDS = [
  { k: "name", label: "名称", alias: ["商品名称", "名称", "品名", "商品", "货品"] },
  { k: "price", label: "售价", alias: ["售价", "价格", "单价", "销售价", "零售价"] },
  { k: "cost", label: "商品成本", alias: ["商品成本", "成本", "进价", "进货价"] },
  { k: "other", label: "其他成本", alias: ["其他成本", "其他费用", "包装成本", "杂费"] },
  { k: "stock", label: "库存", alias: ["库存", "库存数量", "剩余", "数量"] },
  { k: "cat", label: "分类", alias: ["分类", "类目", "品类", "类别", "分类路径"] },
  /* 兼容「一级分类 / 二级分类」两列：很多 Excel 商品表是拆开写的，
     以前只认一个「分类」列，二级列会被丢掉，导入后全挂成一级。 */
  { k: "cat1", label: "一级分类", alias: ["一级分类", "上级分类", "父分类", "大类", "一级类目", "分类1"] },
  { k: "cat2", label: "二级分类", alias: ["二级分类", "下级分类", "子分类", "小类", "二级类目", "分类2"] },
  { k: "barcode", label: "条形码", alias: ["条形码", "条码", "编码", "sku", "barcode"] },
  /* 追溯码：摊主在自己这套里记一个批次/来源编号，导到别的平台也能对上货是从哪来的 */
  { k: "traceCode", label: "追溯码", alias: ["追溯码", "溯源码", "追溯编号", "批次号", "批次", "tracecode", "trace"] },
  { k: "unit", label: "单位", alias: ["单位", "计量单位", "unit"] },
  { k: "step", label: "步长", alias: ["步长", "最小单位", "精度"] },
  { k: "splitFrom", label: "分装来源", alias: ["分装来源", "来源商品", "整卷商品", "母商品", "父商品"] },
  { k: "splitPer", label: "每卷可拆", alias: ["每卷可拆", "可拆份数", "每卷份数", "拆分份数"] },
  { k: "lowStock", label: "低库存阈值", alias: ["低库存阈值", "低库存", "补货阈值", "库存预警", "预警数量", "安全库存"] },
  { k: "desc", label: "商品描述", alias: ["商品描述", "描述", "商品说明", "备注"] },
  { k: "img", label: "图片链接", alias: ["图片链接", "图片", "图片地址", "img", "image"] }
];
function hkey(s) {
  return String(s == null ? "" : s).replace(/[\s\u3000]/g, "").replace(/[（(\[【].*?[）)\]】]/g, "").replace(/[:：*]/g, "").toLowerCase();
}
function detectMap(header = []) {
  const used = {};
  const out = {};
  const plan = FIELDS.map((f) => ({ k: f.k, alias: f.alias.map(hkey) }));
  plan.forEach((f) => {
    for (let i = 0; i < header.length; i++) {
      if (used[i]) continue;
      const h2 = hkey(header[i]);
      if (h2 && f.alias.indexOf(h2) >= 0) {
        out[f.k] = i;
        used[i] = 1;
        return;
      }
    }
  });
  plan.forEach((f) => {
    if (out[f.k] != null) return;
    for (let i = 0; i < header.length; i++) {
      if (used[i]) continue;
      const h2 = hkey(header[i]);
      if (!h2) continue;
      const al = f.alias.slice().sort((a, b) => b.length - a.length).find((a) => h2.indexOf(a) >= 0);
      if (al) {
        out[f.k] = i;
        used[i] = 1;
        return;
      }
    }
  });
  return out;
}
function findHeader(raw) {
  if (!Array.isArray(raw)) return null;
  for (let i = 0; i < Math.min(raw.length, 6); i++) {
    const map = detectMap(raw[i] || []);
    if (map.name != null && map.price != null) return { idx: i, map };
  }
  return null;
}
function splitCatPath(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return { parent: "", leaf: "", path: "" };
  let parts;
  if (/\s*[|｜]\s*/.test(raw)) parts = raw.split(/\s*[|｜]\s*/).filter(Boolean);
  else parts = raw.split(/\s*(?:\/|／|>|＞|›|→|\\|·|•|・|‧)\s*/).filter(Boolean);
  if (parts.length < 2) return { parent: "", leaf: raw, path: raw };
  return { parent: parts[0], leaf: parts[parts.length - 1], path: parts[0] + " / " + parts[parts.length - 1] };
}
function num(v) {
  if (v == null) return NaN;
  const s = String(v).replace(/[¥￥$,\s]/g, "").replace(/(kg|g|ml|米|件|个|份|卷|包|盒|套)$/i, "");
  if (s === "") return NaN;
  const n2 = parseFloat(s);
  return isFinite(n2) ? n2 : NaN;
}
function buildRows(raw, hIdx, map) {
  const out = [];
  for (let r = hIdx + 1; r < raw.length; r++) {
    const cells = raw[r] || [];
    const txt = (c) => String(c == null ? "" : c).trim();
    if (!cells.some((c) => txt(c) !== "")) continue;
    const g = (k) => map[k] == null ? "" : txt(cells[map[k]]);
    const name2 = g("name");
    const price = num(g("price"));
    const errs = [];
    let cat = "";
    let catParent = "";
    if (g("cat2")) {
      const p = splitCatPath(g("cat1"));
      const c = splitCatPath(g("cat2"));
      catParent = c.parent || p.leaf || p.parent;
      cat = c.leaf;
    } else {
      const parsed = splitCatPath(g("cat1") || g("cat"));
      catParent = parsed.parent;
      cat = parsed.leaf;
    }
    const catPath = catParent && catParent !== cat ? catParent + " / " + cat : cat;
    if (!name2) errs.push("缺名称");
    if (!isFinite(price) || price <= 0) errs.push("售价不是正数");
    const unit = g("unit") || "件";
    out.push({
      line: r + 1,
      name: name2,
      price,
      cost: num(g("cost")),
      other: num(g("other")),
      stock: num(g("stock")),
      unit,
      step: num(g("step")),
      cat,
      catParent,
      catPath,
      barcode: g("barcode"),
      traceCode: g("traceCode"),
      splitFrom: g("splitFrom"),
      splitPer: Math.round(num(g("splitPer")) || 0),
      /* 阈值缺省 5：和商品编辑页默认一致；0 表示不提醒 */
      lowStock: isFinite(num(g("lowStock"))) ? Math.max(0, num(g("lowStock"))) : 5,
      desc: g("desc"),
      img: g("img"),
      errs
    });
  }
  return out;
}
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
function csvCell(v) {
  const s = String(v == null ? "" : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCSV(rows) {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
function downloadText(name2, text, mime = "text/csv;charset=utf-8") {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name2;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4e3);
    return true;
  } catch (e) {
    return false;
  }
}
function downloadBytes(name2, bytes, mime = "application/octet-stream") {
  try {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name2;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4e3);
    return true;
  } catch (e) {
    return false;
  }
}
function templateCSV() {
  return toCSV([
    IMP_COLS,
    /* 整卷：常规件类商品 */
    ["街景胶带整卷", "16.80", "8.00", "0.40", "3", "胶带", "690000000001", "B20261201", "卷", "1", "5", "整卷 2 米，撕下来就能用", "", "", ""],
    /* 分装：从整卷拆出来卖，分装来源写母商品名，每卷可拆写份数 */
    ["街景胶带分装2循", "3.50", "1.60", "0.10", "10", "胶带 / 分装", "690000000002", "B20261201-2", "份", "1", "10", "从整卷拆的 2 循小份", "", "街景胶带整卷", "5"],
    /* 称重：步长 0.01，库存可以是小数 */
    ["散装和纸胶带", "120.00", "58.00", "0.00", "3.20", "散装 / 称重", "", "SC-1218", "kg", "0.01", "2", "按顾客要的长度现称", "", "", ""],
    /* 零库存：先把商品建上，到货再补；图片链接要 http(s) 开头 */
    ["卡通贴纸（混装）", "5.00", "1.20", "0.00", "0", "贴纸", "690000000004", "", "张", "1", "20", "一包 20 张，按张卖", "", "", ""]
  ]);
}
function productsToTable(products, categories, stocks, storeId) {
  const rows = [[...IMP_COLS]];
  products.forEach((p) => {
    const c = categories.find((x) => x.id === p.cat);
    const parent = c && c.parentId ? categories.find((x) => x.id === c.parentId) : null;
    const cat = c ? parent ? parent.name + " | " + c.name : c.name : "";
    const src = p.splitFrom ? (products.find((x) => x.id === p.splitFrom) || {}).name || "" : "";
    const qty = stocks.find((s) => s.productId === p.id && s.locType === "store" && s.locId === storeId);
    rows.push([
      p.name,
      Number(p.price || 0).toFixed(2),
      Number(p.cost || 0).toFixed(2),
      Number(p.other || 0).toFixed(2),
      qty ? qty.qty : 0,
      cat,
      p.barcode || "",
      p.traceCode || "",
      p.unit || "件",
      p.step || 1,
      /* 顺序必须和 IMP_COLS 一模一样，否则导回去会串列 */
      Number.isFinite(Number(p.lowStock)) ? Number(p.lowStock) : 5,
      p.desc || "",
      p.img || "",
      src,
      p.splitFrom ? p.splitPer || 0 : ""
    ]);
  });
  return rows;
}
const XLSX_SRC = [
  "https://fastly.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
];
let xlsxPromise = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxPromise) return xlsxPromise;
  xlsxPromise = new Promise((resolve, reject) => {
    let i = 0;
    const next = () => {
      if (i >= XLSX_SRC.length) {
        reject(new Error("xlsx-unavailable"));
        return;
      }
      const s = document.createElement("script");
      s.src = XLSX_SRC[i++];
      s.onload = () => window.XLSX ? resolve(window.XLSX) : next();
      s.onerror = next;
      document.head.appendChild(s);
    };
    next();
  });
  return xlsxPromise;
}
async function readTableFile(file) {
  const isCSV = /\.csv$/i.test(file.name);
  if (isCSV) return { raw: parseCSV(await file.text()), kind: "csv" };
  const X = await loadXLSX();
  const buf = await file.arrayBuffer();
  const wb = X.read(new Uint8Array(buf), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error("empty-workbook");
  const raw = X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: "", raw: false });
  return { raw, kind: "xlsx" };
}
const _hoisted_1 = { class: "crop-sheet" };
const _hoisted_2 = { class: "crop-head" };
const _hoisted_3 = ["disabled"];
const _hoisted_4 = { class: "crop-stage" };
const _hoisted_5 = ["src"];
const _hoisted_6 = {
  key: 1,
  class: "crop-loading"
};
const _hoisted_7 = {
  key: 2,
  class: "crop-error"
};
const _hoisted_8 = { class: "crop-controls" };
const _hoisted_9 = ["disabled"];
const _hoisted_10 = ["disabled"];
const _hoisted_11 = { class: "crop-actions" };
const _hoisted_12 = ["disabled"];
const _hoisted_13 = ["disabled"];
const _sfc_main = {
  __name: "ImageCropSheet",
  props: {
    show: Boolean,
    src: { type: String, default: "" },
    aspect: { type: Number, default: 4 / 3 }
  },
  emits: ["update:show", "confirm"],
  setup(__props, { emit: __emit }) {
    const props2 = __props;
    const emit = __emit;
    const boxEl = ref(null);
    const imgEl = ref(null);
    const boxW = ref(320);
    const boxH = ref(240);
    const natW = ref(1);
    const natH = ref(1);
    const zoom = ref(1);
    const offX = ref(0);
    const offY = ref(0);
    const ready = ref(false);
    const busy = ref(false);
    const error = ref("");
    let drag = null;
    const baseScale = computed(() => Math.max(boxW.value / natW.value, boxH.value / natH.value));
    const dispW = computed(() => Math.max(1, natW.value * baseScale.value * zoom.value));
    const dispH = computed(() => Math.max(1, natH.value * baseScale.value * zoom.value));
    const imgStyle = computed(() => ({
      width: dispW.value + "px",
      height: dispH.value + "px",
      left: "calc(50% + " + offX.value + "px)",
      top: "calc(50% + " + offY.value + "px)",
      transform: "translate(-50%, -50%)"
    }));
    function measure() {
      const el = boxEl.value;
      if (!el) return;
      if (el.clientWidth > 0) boxW.value = el.clientWidth;
      if (el.clientHeight > 0) boxH.value = el.clientHeight;
      clampOffsets();
    }
    function clampOffsets() {
      const maxX = Math.max(0, (dispW.value - boxW.value) / 2);
      const maxY = Math.max(0, (dispH.value - boxH.value) / 2);
      offX.value = Math.min(maxX, Math.max(-maxX, offX.value));
      offY.value = Math.min(maxY, Math.max(-maxY, offY.value));
    }
    function resetView() {
      zoom.value = 1;
      offX.value = 0;
      offY.value = 0;
      nextTick(clampOffsets);
    }
    function onImgLoad(e) {
      natW.value = e.target.naturalWidth || 1;
      natH.value = e.target.naturalHeight || 1;
      ready.value = true;
      nextTick(() => {
        measure();
        resetView();
      });
    }
    function onImgError() {
      ready.value = false;
      error.value = "这张图读不出来，换一张试试";
    }
    function onPointerDown(e) {
      if (!ready.value || busy.value) return;
      drag = { x: e.clientX, y: e.clientY, ox: offX.value, oy: offY.value };
      if (e.currentTarget && e.currentTarget.setPointerCapture) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) {
        }
      }
    }
    function onPointerMove(e) {
      if (!drag) return;
      offX.value = drag.ox + (e.clientX - drag.x);
      offY.value = drag.oy + (e.clientY - drag.y);
      clampOffsets();
    }
    function onPointerUp() {
      drag = null;
    }
    function onWheel(e) {
      if (!ready.value || busy.value) return;
      zoom.value = Math.min(3, Math.max(1, zoom.value + (e.deltaY > 0 ? -0.08 : 0.08)));
      clampOffsets();
    }
    function canvasBlob(canvas) {
      return new Promise((resolve, reject) => {
        canvas.toBlob((b) => b ? resolve(b) : reject(new Error("blob-failed")), "image/jpeg", 0.84);
      });
    }
    async function confirm() {
      if (!ready.value || busy.value || !imgEl.value) return;
      busy.value = true;
      error.value = "";
      try {
        const outW = 600;
        const outH = Math.round(outW / props2.aspect);
        const cv = document.createElement("canvas");
        cv.width = outW;
        cv.height = outH;
        const scale = dispW.value / natW.value;
        const sx = (dispW.value / 2 - boxW.value / 2 - offX.value) / scale;
        const sy = (dispH.value / 2 - boxH.value / 2 - offY.value) / scale;
        const sw = boxW.value / scale;
        const sh = boxH.value / scale;
        cv.getContext("2d").drawImage(imgEl.value, sx, sy, sw, sh, 0, 0, outW, outH);
        const blob = await canvasBlob(cv);
        const dataUrl = cv.toDataURL("image/jpeg", 0.84);
        emit("confirm", { blob, dataUrl, width: outW, height: outH });
        emit("update:show", false);
      } catch (e) {
        error.value = "裁剪失败，换一张本地图片试试";
      } finally {
        busy.value = false;
      }
    }
    function close() {
      if (busy.value) return;
      emit("update:show", false);
    }
    watch([() => props2.show, () => props2.src], async ([show]) => {
      if (!show) {
        drag = null;
        return;
      }
      zoom.value = 1;
      offX.value = 0;
      offY.value = 0;
      ready.value = false;
      busy.value = false;
      error.value = "";
      await nextTick();
      measure();
      setTimeout(measure, 80);
    });
    return (_ctx, _cache) => {
      const _component_var_popup = resolveComponent("var-popup");
      return openBlock(), createBlock(_component_var_popup, {
        show: __props.show,
        position: "bottom",
        "close-on-click-overlay": !busy.value,
        "onUpdate:show": _cache[1] || (_cache[1] = (v) => emit("update:show", v))
      }, {
        default: withCtx(() => [
          createBaseVNode("div", _hoisted_1, [
            createBaseVNode("header", _hoisted_2, [
              _cache[2] || (_cache[2] = createBaseVNode("b", null, "裁剪商品图", -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                "aria-label": "关闭",
                disabled: busy.value,
                onClick: close
              }, [
                createVNode(_sfc_main$2, {
                  name: "close",
                  size: 18
                })
              ], 8, _hoisted_3)
            ]),
            _cache[5] || (_cache[5] = createBaseVNode("p", { class: "crop-hint" }, "拖动图片调整位置，滑块缩放。商品图统一按 4:3 保存，避免列表里比例不一致。", -1)),
            createBaseVNode("div", _hoisted_4, [
              createBaseVNode("div", {
                ref_key: "boxEl",
                ref: boxEl,
                class: "crop-box",
                style: normalizeStyle({ aspectRatio: String(__props.aspect), "--crop-aspect": String(__props.aspect) }),
                onPointerdown: onPointerDown,
                onPointermove: onPointerMove,
                onPointerup: onPointerUp,
                onPointercancel: onPointerUp,
                onWheel: withModifiers(onWheel, ["prevent"]),
                onDblclick: resetView
              }, [
                __props.src ? (openBlock(), createElementBlock("img", {
                  key: 0,
                  ref_key: "imgEl",
                  ref: imgEl,
                  src: __props.src,
                  alt: "待裁剪图片",
                  style: normalizeStyle(imgStyle.value),
                  draggable: "false",
                  onLoad: onImgLoad,
                  onError: onImgError
                }, null, 44, _hoisted_5)) : createCommentVNode("", true),
                _cache[3] || (_cache[3] = createBaseVNode("div", {
                  class: "crop-grid",
                  "aria-hidden": "true"
                }, null, -1)),
                !ready.value && !error.value ? (openBlock(), createElementBlock("div", _hoisted_6, "图片加载中…")) : createCommentVNode("", true),
                error.value ? (openBlock(), createElementBlock("div", _hoisted_7, toDisplayString(error.value), 1)) : createCommentVNode("", true)
              ], 36)
            ]),
            createBaseVNode("div", _hoisted_8, [
              _cache[4] || (_cache[4] = createBaseVNode("span", { class: "crop-zoom-label" }, "缩放", -1)),
              withDirectives(createBaseVNode("input", {
                "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => zoom.value = $event),
                class: "crop-range",
                type: "range",
                min: "1",
                max: "3",
                step: "0.01",
                disabled: !ready.value || busy.value,
                onInput: clampOffsets
              }, null, 40, _hoisted_9), [
                [
                  vModelText,
                  zoom.value,
                  void 0,
                  { number: true }
                ]
              ]),
              createBaseVNode("button", {
                class: "chip",
                disabled: !ready.value || busy.value,
                onClick: resetView
              }, "重置", 8, _hoisted_10)
            ]),
            createBaseVNode("div", _hoisted_11, [
              createBaseVNode("button", {
                class: "crop-btn ghost",
                disabled: busy.value,
                onClick: close
              }, "取消", 8, _hoisted_12),
              createBaseVNode("button", {
                class: "crop-btn primary",
                disabled: !ready.value || busy.value,
                onClick: confirm
              }, toDisplayString(busy.value ? "正在生成…" : "裁剪并使用"), 9, _hoisted_13)
            ])
          ])
        ]),
        _: 1
      }, 8, ["show", "close-on-click-overlay"]);
    };
  }
};
const ImageCropSheet = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-fa1c0691"]]);
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 4294967295;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = /* @__PURE__ */ new Date();
  const dosTime = (now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1) & 65535;
  const dosDate = (now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()) & 65535;
  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 67324752, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 2048, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, dosTime, true);
    dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    chunks.push(local, data);
    const cen = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 33639248, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 2048, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cen.set(nameBytes, 46);
    central.push(cen);
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((n2, c) => n2 + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 101010256, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  for (const c of central) {
    out.set(c, p);
    p += c.length;
  }
  out.set(end, p);
  return out;
}
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const colName = (i) => {
  let n2 = i + 1;
  let s = "";
  while (n2 > 0) {
    const m = (n2 - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n2 = Math.floor((n2 - 1) / 26);
  }
  return s;
};
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="0.0%"/><numFmt numFmtId="167" formatCode="&quot;¥&quot;#,##0.00"/></numFmts>
<fonts count="9">
<font><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="16"/><color rgb="FF0B6B62"/><name val="等线"/></font>
<font><sz val="9"/><color rgb="FF7C8A83"/><name val="等线"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="等线"/></font>
<font><b/><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="19"/><color rgb="FF0B2D27"/><name val="等线"/></font>
<font><b/><sz val="12"/><color rgb="FF0A7F74"/><name val="等线"/></font>
<font><sz val="10"/><color rgb="FF03B8A6"/><name val="等线"/></font>
<font><b/><sz val="10"/><color rgb="FF0A7F74"/><name val="等线"/></font>
</fonts>
<fills count="6">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0B6B62"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1FAF7"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6E9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEDF6F1"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFDCE2DB"/></left><right style="thin"><color rgb="FFDCE2DB"/></right><top style="thin"><color rgb="FFDCE2DB"/></top><bottom style="thin"><color rgb="FFDCE2DB"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="30">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="167" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="165" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
const STYLE = {
  normal: 0,
  title: 1,
  note: 2,
  head: 3,
  text: 4,
  money: 5,
  int: 6,
  sumMoney: 7,
  sumText: 8,
  center: 9,
  /* 以下是「多维度报表」用的看板样式 */
  section: 10,
  kpiValue: 11,
  kpiLabel: 12,
  noteWrap: 13,
  zebraText: 14,
  zebraMoney: 15,
  zebraInt: 16,
  zebraCenter: 17,
  kpiBold: 18,
  noteWarm: 19,
  kpiMoney: 20,
  kpiInt: 21,
  barText: 22,
  zebraBar: 23,
  barPeak: 24,
  wrap: 25,
  sumCenter: 26,
  wrapBorder: 27,
  top: 28,
  moneyTop: 29
};
function sheetXml(sheet, drawingRelId) {
  const rows = sheet.rows || [];
  const cols = sheet.cols || [];
  const heights = sheet.heights || {};
  const merges = [];
  const parts = [];
  let maxCol = 0;
  rows.forEach((cells, ri) => {
    const r = ri + 1;
    const h2 = Number(heights[r]) || Number(sheet.rowHeight) || 0;
    const rowAttr = h2 > 0 ? ` ht="${h2}" customHeight="1"` : "";
    const cs = [];
    (cells || []).forEach((cell, ci) => {
      if (ci + 1 > maxCol) maxCol = ci + 1;
      if (cell === null || cell === void 0 || cell === "") return;
      const obj = typeof cell === "object" ? cell : { v: cell };
      const v = obj.v;
      if (v === null || v === void 0 || v === "") return;
      const isNum = typeof v === "number" && Number.isFinite(v);
      const s = obj.s !== void 0 ? obj.s : isNum ? STYLE.money : STYLE.text;
      const ref2 = colName(ci) + r;
      if (isNum) {
        cs.push(`<c r="${ref2}" s="${s}"><v>${v}</v></c>`);
      } else {
        cs.push(`<c r="${ref2}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`);
      }
      if (obj.merge && obj.merge > 1) {
        merges.push(`${ref2}:${colName(ci + obj.merge - 1)}${r}`);
      }
    });
    if (cs.length) parts.push(`<row r="${r}"${rowAttr}>${cs.join("")}</row>`);
  });
  const colsXml = cols.length ? "<cols>" + cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>" : "";
  const freeze = Number(sheet.freeze) || 0;
  const gridAttr = sheet.grid === false ? ' showGridLines="0"' : "";
  const viewXml = freeze > 0 ? `<sheetViews><sheetView workbookViewId="0"${gridAttr}><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : `<sheetViews><sheetView workbookViewId="0"${gridAttr}/></sheetViews>`;
  const filterXml = sheet.filter && maxCol > 1 && rows.length > 1 ? `<autoFilter ref="A1:${colName(maxCol - 1)}${rows.length}"/>` : "";
  const mergesXml = merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
  const barsXml = (sheet.bars || []).map((b, i) => {
    const from = Number(b.from) || 2;
    const to = Number(b.to) || from;
    const color = b.color || "FF03B8A6";
    return `<conditionalFormatting sqref="${b.col}${from}:${b.col}${to}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${color}"/></dataBar></cfRule></conditionalFormatting>`;
  }).join("");
  const sheetPr = sheet.color || sheet.print !== false ? "<sheetPr>" + (sheet.color ? `<tabColor rgb="${sheet.color}"/>` : "") + (sheet.print !== false ? '<pageSetUpPr fitToPage="1"/>' : "") + "</sheetPr>" : "";
  const printXml = sheet.print === false ? "" : `<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${Number(sheet.fitHeight) || 0}"/>`;
  const drawingXml2 = drawingRelId ? `<drawing r:id="${drawingRelId}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${sheetPr}${viewXml}${colsXml}<sheetData>${parts.join("")}</sheetData>${filterXml}${mergesXml}${barsXml}${printXml}${drawingXml2}</worksheet>`;
}
function drawingXml(images) {
  const anchors = images.map((im, i) => {
    const cx = Math.round((Number(im.width) || 120) * 9525);
    const cy = Math.round((Number(im.height) || 80) * 9525);
    const col = Math.max(0, Number(im.col) || 0);
    const row = Math.max(0, Number(im.row) || 0);
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="${esc(im.name || "示例图" + (i + 1))}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchors}</xdr:wsDr>`;
}
function drawingRelsXml(images) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${images.map((im, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${im._mediaName}"/>`).join("\n")}
</Relationships>`;
}
function sheetRelsXml(sheetNo) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${sheetNo}.xml"/>
</Relationships>`;
}
function buildXlsx(sheets) {
  const list = (sheets || []).filter((s) => s && s.rows && s.rows.length);
  const enc = new TextEncoder();
  const files = [];
  const drawingSheets = [];
  let mediaNo = 0;
  list.forEach((s, i) => {
    const images = (s.images || []).filter((im) => im && im.data && im.data.length);
    if (!images.length) return;
    const start = mediaNo + 1;
    images.forEach((im, j) => {
      im._mediaName = "image" + (start + j) + ".png";
    });
    mediaNo += images.length;
    drawingSheets.push({ sheetNo: i + 1, images });
  });
  const drawingOverrides = drawingSheets.map((d) => `<Override PartName="/xl/drawings/drawing${d.sheetNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join("\n");
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>${drawingSheets.length ? '\n<Default Extension="png" ContentType="image/png"/>' : ""}
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${list.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n")}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${drawingOverrides ? "\n" + drawingOverrides : ""}
</Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
  const printSheets = list.map((s, i) => s.printTitles ? { i, s } : null).filter(Boolean);
  const definedNames = printSheets.length ? "<definedNames>" + printSheets.map(({ i, s }) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc((s.name || "Sheet").slice(0, 31))}'!$${s.printTitles}:$${s.printTitles}</definedName>`).join("") + "</definedNames>" : "";
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${list.map((s, i) => `<sheet name="${esc((s.name || "Sheet" + (i + 1)).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${definedNames}
</workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${list.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n")}
<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  files.push({ name: "[Content_Types].xml", data: enc.encode(contentTypes) });
  files.push({ name: "_rels/.rels", data: enc.encode(rootRels) });
  files.push({ name: "xl/workbook.xml", data: enc.encode(workbook) });
  files.push({ name: "xl/_rels/workbook.xml.rels", data: enc.encode(wbRels) });
  files.push({ name: "xl/styles.xml", data: enc.encode(STYLES_XML) });
  list.forEach((s, i) => {
    const drawing = drawingSheets.find((d) => d.sheetNo === i + 1);
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc.encode(sheetXml(s, drawing ? "rId1" : "")) });
  });
  drawingSheets.forEach((d) => {
    files.push({ name: `xl/drawings/drawing${d.sheetNo}.xml`, data: enc.encode(drawingXml(d.images)) });
    files.push({ name: `xl/drawings/_rels/drawing${d.sheetNo}.xml.rels`, data: enc.encode(drawingRelsXml(d.images)) });
    files.push({ name: `xl/worksheets/_rels/sheet${d.sheetNo}.xml.rels`, data: enc.encode(sheetRelsXml(d.sheetNo)) });
    d.images.forEach((im) => {
      files.push({ name: `xl/media/${im._mediaName}`, data: im.data });
    });
  });
  return zipStore(files);
}
const IMG_COL = 15;
const EXTRA_HEAD = "示例图（不用填）";
const TEMPLATE_COLS = [20, 9, 9, 9, 9, 18, 17, 17, 7, 7, 9, 38, 38, 18, 9, 20];
function roundRect(ctx, x, y, w, h2, r) {
  const rr = Math.min(r, w / 2, h2 / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h2, rr);
  ctx.arcTo(x + w, y + h2, x, y + h2, rr);
  ctx.arcTo(x, y + h2, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function drawExample(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FBF7EE";
  ctx.fillRect(0, 0, 240, 160);
  if (kind === "roll") {
    ctx.fillStyle = "#E8D8B8";
    ctx.beginPath();
    ctx.arc(92, 68, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0B6B62";
    ctx.beginPath();
    ctx.arc(92, 68, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FBF7EE";
    ctx.beginPath();
    ctx.arc(92, 68, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0B6B62";
    roundRect(ctx, 126, 55, 58, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#D9C9A8";
    roundRect(ctx, 126, 78, 50, 8, 4);
    ctx.fill();
  } else if (kind === "split") {
    ctx.save();
    ctx.translate(120, 70);
    ctx.rotate(-0.16);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? "#0B6B62" : "#E6D5B5";
      roundRect(ctx, -60 + i * 5, -28 + i * 18, 120, 22, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.45)";
      roundRect(ctx, -52 + i * 5, -24 + i * 18, 70, 4, 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === "bulk") {
    ctx.strokeStyle = "#E8D8B8";
    ctx.lineWidth = 34;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(42, 84);
    ctx.bezierCurveTo(80, 24, 142, 116, 196, 56);
    ctx.stroke();
    ctx.strokeStyle = "#0B6B62";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(42, 84);
    ctx.bezierCurveTo(80, 24, 142, 116, 196, 56);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 78);
    ctx.bezierCurveTo(80, 18, 142, 110, 196, 50);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#FFFFFF";
    roundRect(ctx, 50, 24, 140, 102, 10);
    ctx.fill();
    ctx.strokeStyle = "#E3DACB";
    ctx.lineWidth = 2;
    ctx.stroke();
    const colors = ["#0B6B62", "#D98C5F", "#C89E4C", "#5B7C99"];
    const spots = [[72, 48], [126, 46], [74, 92], [128, 90]];
    spots.forEach((p, i) => {
      ctx.fillStyle = colors[i];
      if (i % 2) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 17, 0, Math.PI * 2);
        ctx.fill();
      } else {
        roundRect(ctx, p[0] - 17, p[1] - 17, 34, 34, 7);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,.7)";
      ctx.beginPath();
      ctx.arc(p[0] - 6, p[1] - 6, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.fillStyle = "#0B2D27";
  ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "center";
  const label = { roll: "整卷", split: "分装", bulk: "散装称重", sticker: "贴纸混装" }[kind];
  ctx.fillText(label, 120, 148);
  ctx.fillStyle = "#8A9891";
  ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText("示例图 · 不用填", 120, 16);
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("示例图生成失败"));
        return;
      }
      try {
        resolve(new Uint8Array(await blob.arrayBuffer()));
      } catch (e) {
        reject(e);
      }
    }, "image/png");
  });
}
async function buildImportTemplateXlsx() {
  const pics = await Promise.all(["roll", "split", "bulk", "sticker"].map(drawExample));
  const csvRows = parseCSV(templateCSV());
  const rows = csvRows.map((r, ri) => {
    const cells = r.slice(0, 15).map((v, ci) => ({
      v,
      s: ri === 0 ? STYLE.head : ci === 11 || ci === 12 ? STYLE.wrapBorder : STYLE.top
    }));
    cells.push({ v: ri === 0 ? EXTRA_HEAD : "", s: ri === 0 ? STYLE.head : STYLE.top });
    return cells;
  });
  return buildXlsx([{
    name: "商品导入模板",
    cols: TEMPLATE_COLS,
    rows,
    heights: { 1: 32, 2: 74, 3: 74, 4: 74, 5: 74 },
    freeze: 1,
    images: pics.map((data, i) => ({
      data,
      width: 120,
      height: 80,
      col: IMG_COL,
      row: i + 1,
      name: "示例图" + (i + 1)
    }))
  }]);
}
const IMPORT_TEMPLATE_XLSX_NAME = "83摊盈助手-商品导入模板-含示例.xlsx";
const DB_NAME = "bz83_bulk_import_images";
const STORE = "images";
const VERSION = 1;
const BULK_IMAGE_TTL_MS = 6 * 60 * 60 * 1e3;
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no-indexeddb"));
      return;
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("db-open-failed"));
  });
  return dbPromise;
}
function tx(mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    try {
      result = fn(store);
    } catch (e) {
      reject(e);
      return;
    }
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || new Error("db-tx-failed"));
    t.onabort = () => reject(t.error || new Error("db-tx-aborted"));
  }));
}
function isBulkImageRef(v) {
  return /^bulkimg:[a-z0-9]+$/i.test(String(v || "").trim());
}
function bulkImageId(v) {
  return isBulkImageRef(v) ? String(v).trim().slice(8) : "";
}
async function putBulkImage(data) {
  const id = "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const rec = {
    id,
    dataUrl: data.dataUrl || "",
    original: data.original || data.dataUrl || "",
    width: data.width || 0,
    height: data.height || 0,
    at: Date.now()
  };
  await tx("readwrite", (store) => store.put(rec));
  return { id, ref: "bulkimg:" + id, ...rec };
}
async function getBulkImage(refOrId) {
  const id = String(refOrId || "").startsWith("bulkimg:") ? bulkImageId(refOrId) : String(refOrId || "");
  if (!id) return null;
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, "readonly");
      const req = t.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error("db-get-failed"));
    });
  } catch (e) {
    return null;
  }
}
async function cleanupBulkImages(maxAgeMs = BULK_IMAGE_TTL_MS) {
  const cutoff = Date.now() - Math.max(0, Number(maxAgeMs) || BULK_IMAGE_TTL_MS);
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      const store = t.objectStore(STORE);
      let removed = 0;
      const req = store.openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return;
        const at = Number(cur.value && cur.value.at) || 0;
        if (!at || at < cutoff) {
          cur.delete();
          removed++;
        }
        cur.continue();
      };
      req.onerror = () => reject(req.error || new Error("db-cleanup-failed"));
      t.oncomplete = () => resolve(removed);
      t.onerror = () => reject(t.error || new Error("db-cleanup-failed"));
    });
  } catch (e) {
    return -1;
  }
}
async function clearBulkImages() {
  try {
    await tx("readwrite", (store) => store.clear());
    return true;
  } catch (e) {
    return false;
  }
}
async function deleteBulkImages(refs) {
  const ids = (refs || []).map((v) => String(v || "").startsWith("bulkimg:") ? bulkImageId(v) : String(v || "")).filter(Boolean);
  if (!ids.length) return;
  try {
    await tx("readwrite", (store) => {
      ids.forEach((id) => store.delete(id));
    });
  } catch (e) {
  }
}
export {
  call as $,
  getStyle as A,
  BrandMark as B,
  isFunction as C,
  inMobile as D,
  camelize as E,
  withInstall as F,
  withPropsDefaultsSetter as G,
  isNumeric as H,
  IMP_COLS as I,
  inBrowser as J,
  isString as K,
  toNumber as L,
  isNumber as M,
  getScrollTop as N,
  getScrollLeft as O,
  kebabCase as P,
  isObject as Q,
  isWindow as R,
  STYLE as S,
  defineListenerProp as T,
  useParent as U,
  useChildren as V,
  usePopup as W,
  onWindowResize as X,
  useResizeObserver as Y,
  onSmartMounted as Z,
  _export_sfc as _,
  _sfc_main$2 as a,
  isEmpty as a0,
  doubleRaf as a1,
  raf as a2,
  pickProps as a3,
  useClientId as a4,
  useValidation as a5,
  preventDefault as a6,
  formatElevation as a7,
  normalizeToArray as a8,
  props as a9,
  useVModel as aa,
  mountInstance as ab,
  useEventListener as ac,
  downloadText as ad,
  findHeader as ae,
  downloadBytes as af,
  dataUrlToBlob as ag,
  productsToTable as ah,
  toCSV as ai,
  splitCatPath as aj,
  compressImageFile as ak,
  brandMarkRaw as al,
  ImageCropSheet as b,
  buildImportTemplateXlsx as c,
  detectMap as d,
  IMPORT_TEMPLATE_XLSX_NAME as e,
  buildXlsx as f,
  clearBulkImages as g,
  getBulkImage as h,
  isBulkImageRef as i,
  deleteBulkImages as j,
  putBulkImage as k,
  buildRows as l,
  cleanupBulkImages as m,
  BULK_IMAGE_TTL_MS as n,
  assert as o,
  parseCSV as p,
  hasOwn as q,
  readTableFile as r,
  stdin_default as s,
  templateCSV as t,
  uploadToImgHost as u,
  keyInProvides as v,
  createNamespace as w,
  stdin_default$2 as x,
  supportTouch as y,
  getRect as z
};
