// node_modules/@remix-run/dom/dist/lib/component.js
function createElement(type, props, ...children) {
  if (children.length > 0) {
    props.children = children;
  }
  return { type, props, $rmx: true };
}
function createComponent(config) {
  let taskQueue = [];
  let renderCtrl = new AbortController();
  let connectedCtrl = new AbortController();
  let contextValue = void 0;
  let getContent = null;
  let scheduleUpdate = () => {
    throw new Error("scheduleUpdate not implemented");
  };
  let context = {
    set: (value) => {
      contextValue = value;
    },
    get: (type) => {
      return config.getContext(type);
    }
  };
  let handle = {
    id: config.id,
    render: (task) => {
      if (task)
        taskQueue.push(task);
      scheduleUpdate();
    },
    queueTask: (task) => {
      taskQueue.push(task);
    },
    raise: config.raise,
    frame: config.frame,
    context,
    disconnectedSignal: connectedCtrl.signal
  };
  function dequeueTasks() {
    return taskQueue.splice(0, taskQueue.length).map((task) => task.bind(handle, renderCtrl.signal));
  }
  function render(props) {
    if (connectedCtrl.signal.aborted) {
      console.warn("render called after component was removed, potential application memory leak");
      return [null, []];
    }
    renderCtrl.abort();
    renderCtrl = new AbortController();
    if (!getContent) {
      let result = config.type.call(handle, props);
      if (typeof result === "function") {
        getContent = (props2) => result.call(handle, props2, renderCtrl.signal);
      } else {
        getContent = (props2) => config.type.call(handle, props2);
      }
    }
    let node = getContent(props);
    return [node, dequeueTasks()];
  }
  function remove2() {
    connectedCtrl.abort();
    return dequeueTasks();
  }
  function setScheduleUpdate(_scheduleUpdate) {
    scheduleUpdate = _scheduleUpdate;
  }
  function getContextValue() {
    return contextValue;
  }
  return { render, remove: remove2, setScheduleUpdate, frame: config.frame, getContextValue };
}
function Frame(_) {
  return null;
}
function Fragment(_) {
  return null;
}
function Catch(_) {
  return null;
}
function createFrameHandle(def) {
  return Object.assign(new EventTarget(), {
    src: "/",
    replace: notImplemented("replace not implemented"),
    reload: notImplemented("reload not implemented")
  }, def);
}
function notImplemented(msg) {
  return () => {
    throw new Error(msg);
  };
}

// node_modules/@remix-run/dom/dist/lib/invariant.js
function invariant(assertion, message) {
  let prefix = "Framework invariant";
  if (assertion)
    return;
  throw new Error(message ? `${prefix}: ${message}` : prefix);
}

// node_modules/@remix-run/events/dist/lib/events.js
var _debug = false;
function log(...args) {
  if (_debug) {
    console.log("DEBUG", ...args);
  }
}
function events(target, initialDescriptors) {
  let descriptors = [];
  let cleanups = [];
  let on = (nextDescriptors) => {
    if (!nextDescriptors) {
      nextDescriptors = [];
    }
    if (!Array.isArray(nextDescriptors)) {
      nextDescriptors = [nextDescriptors];
    }
    if (descriptorsChanged(descriptors, nextDescriptors)) {
      cleanupAll(cleanups);
      cleanups = [];
      if (nextDescriptors.length > 0) {
        attachAllEvents(target, nextDescriptors, cleanups);
      }
      descriptors = nextDescriptors;
    } else {
      updateHandlersInPlace(descriptors, nextDescriptors);
    }
  };
  let cleanup = () => {
    cleanupAll(cleanups);
    descriptors = [];
    cleanups = [];
  };
  if (initialDescriptors) {
    on(initialDescriptors);
    return cleanup;
  }
  return { on, cleanup };
}
function bind(type, handler, options) {
  return { type, handler, options };
}
function shallowEqual(a, b) {
  if (a === b)
    return true;
  if (!a || !b)
    return false;
  if (typeof a !== "object" || typeof b !== "object")
    return false;
  let keysA = Object.keys(a);
  let keysB = Object.keys(b);
  if (keysA.length !== keysB.length)
    return false;
  for (let key of keysA) {
    if (a[key] !== b[key])
      return false;
  }
  return true;
}
function createDispatcher(target, type) {
  return (options, originalEvent) => {
    let customEvent = new CustomEvent(type, {
      bubbles: true,
      cancelable: true,
      ...options
    });
    if (originalEvent) {
      let originalStopPropagation = customEvent.stopPropagation.bind(customEvent);
      customEvent.stopPropagation = () => {
        originalStopPropagation();
        originalEvent.stopPropagation();
      };
    }
    target.dispatchEvent(customEvent);
  };
}
function prepareInteractions(target, descriptors, cleanups) {
  let seenEventTypes = /* @__PURE__ */ new Set();
  for (let descriptor of descriptors) {
    if (seenEventTypes.has(descriptor.type)) {
      continue;
    }
    seenEventTypes.add(descriptor.type);
    let dispatch = createDispatcher(target, descriptor.type);
    let factoryResult = descriptor.factory({ dispatch, target }, descriptor.factoryOptions);
    if (factoryResult) {
      let factoryCleanups = Array.isArray(factoryResult) ? factoryResult : [factoryResult];
      cleanups.push(...factoryCleanups);
    }
  }
}
function attach(target, eventType, descriptors, cleanups) {
  log("attach", { target, eventType, descriptors });
  let preventedEvents = /* @__PURE__ */ new Set();
  for (let descriptor of descriptors) {
    let controller = new AbortController();
    let wrappedHandler = (event) => {
      controller.abort(new DOMException("Handler reentered", "EventReentry"));
      controller = new AbortController();
      log("wrappedHandler", { target, eventType, event });
      if (preventedEvents.has(event)) {
        log("prevented", { target, eventType, event });
        return;
      }
      let call = descriptor.handler(event, controller.signal);
      if (call instanceof Promise) {
        call.catch((e) => {
          if (e instanceof DOMException && e.name === "EventReentry") {
          } else {
            throw e;
          }
        });
      }
      if (event.defaultPrevented) {
        preventedEvents.add(event);
        setTimeout(() => preventedEvents.delete(event), 0);
      }
    };
    target.addEventListener(eventType, wrappedHandler, descriptor.options);
    cleanups.push(() => {
      controller.abort();
      target.removeEventListener(eventType, wrappedHandler, descriptor.options);
    });
  }
}
function attachStandardEvents(target, descriptors, cleanups) {
  let eventsByType = /* @__PURE__ */ new Map();
  for (let descriptor of descriptors) {
    if (!eventsByType.has(descriptor.type)) {
      eventsByType.set(descriptor.type, []);
    }
    eventsByType.get(descriptor.type).push(descriptor);
  }
  for (let [type, descriptors2] of eventsByType) {
    attach(target, type, descriptors2, cleanups);
  }
}
function attachInteractions(target, descriptors, cleanups) {
  let byType = /* @__PURE__ */ new Map();
  for (let descriptor of descriptors) {
    if (!byType.has(descriptor.type)) {
      byType.set(descriptor.type, []);
    }
    byType.get(descriptor.type).push(descriptor);
  }
  for (let [type, descriptors2] of byType) {
    attach(target, type, descriptors2, cleanups);
  }
}
function attachAllEvents(target, descriptors, cleanups) {
  let { custom, standard } = splitDescriptors(descriptors);
  prepareInteractions(target, custom, cleanups);
  attachInteractions(target, custom, cleanups);
  attachStandardEvents(target, standard, cleanups);
}
function splitDescriptors(descriptors) {
  let custom = [];
  let standard = [];
  for (let descriptor of descriptors) {
    if (isInteractionDescriptor(descriptor)) {
      custom.push(descriptor);
    } else {
      standard.push(descriptor);
    }
  }
  return { custom, standard };
}
function isInteractionDescriptor(descriptor) {
  return descriptor.isCustom === true;
}
function descriptorsChanged(descriptors, nextDescriptors) {
  if (descriptors.length !== nextDescriptors.length) {
    return true;
  }
  for (let i = 0; i < descriptors.length; i++) {
    let current = descriptors[i];
    let next = nextDescriptors[i];
    if (current.type !== next.type || current.isCustom !== next.isCustom || !shallowEqual(current.options, next.options) || !shallowEqual(current.factoryOptions, next.factoryOptions)) {
      return true;
    }
  }
  return false;
}
function updateHandlersInPlace(descriptors, nextDescriptors) {
  for (let i = 0; i < nextDescriptors.length; i++) {
    descriptors[i].handler = nextDescriptors[i].handler;
  }
}
function cleanupAll(cleanups) {
  for (let cleanup of cleanups)
    cleanup();
}

// node_modules/@remix-run/events/dist/lib/targets.js
function createTargetProxy() {
  return new Proxy(function targetFunction(type, handler, options) {
    return bind(type, handler, options);
  }, {
    get(target, prop) {
      if (typeof prop === "string") {
        return function(handler, options) {
          return bind(prop, handler, options);
        };
      }
      return target[prop];
    }
  });
}
var dom = createTargetProxy();
var xhr = createTargetProxy();
var win = createTargetProxy();
var doc = createTargetProxy();
var ws = createTargetProxy();

// node_modules/@remix-run/events/dist/lib/event-type.js
function createEventType(eventName) {
  let binder = (handler, options) => {
    return {
      type: eventName,
      handler,
      options
    };
  };
  let createEvent = (...args) => {
    let init = args[0];
    return new CustomEvent(eventName, {
      bubbles: true,
      cancelable: true,
      ...init
    });
  };
  return [binder, createEvent];
}

// node_modules/@remix-run/style/dist/lib/style.js
function camelToKebab(str) {
  return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
function isComplexSelector(key) {
  return key.startsWith("&") || key.startsWith("@") || key.startsWith(":") || key.startsWith("[") || key.startsWith(".");
}
function isKeyframesAtRule(key) {
  if (!key.startsWith("@"))
    return false;
  let lower = key.toLowerCase();
  return lower.startsWith("@keyframes") || lower.startsWith("@-webkit-keyframes") || lower.startsWith("@-moz-keyframes") || lower.startsWith("@-o-keyframes");
}
function hashStyle(obj) {
  let sortedEntries = Object.entries(obj).sort(([a], [b]) => a.localeCompare(b));
  let str = JSON.stringify(sortedEntries);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    let char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}
function styleToCss(styles, selector = "") {
  let baseDeclarations = [];
  let nestedBlocks = [];
  let atRules = [];
  let preludeAtRules = [];
  for (let [key, value] of Object.entries(styles)) {
    if (isComplexSelector(key)) {
      if (key.startsWith("@")) {
        if (key.startsWith("@function")) {
          let body = atRuleBodyToCss(value);
          if (body.trim().length > 0) {
            preludeAtRules.push(`${key} {
${indent(body, 2)}
}`);
          } else {
            preludeAtRules.push(`${key} {
}`);
          }
        } else if (isKeyframesAtRule(key)) {
          let body = keyframesBodyToCss(value);
          if (body.trim().length > 0) {
            preludeAtRules.push(`${key} {
${indent(body, 2)}
}`);
          } else {
            preludeAtRules.push(`${key} {
}`);
          }
        } else {
          let inner = styleToCss(value, selector);
          if (inner.trim().length > 0) {
            atRules.push(`${key} {
${indent(inner, 2)}
}`);
          } else {
            atRules.push(`${key} {
  ${selector} {
  }
}`);
          }
        }
        continue;
      }
      let nestedContent = "";
      for (let [prop, propValue] of Object.entries(value)) {
        if (propValue != null) {
          nestedContent += `    ${camelToKebab(prop)}: ${propValue};
`;
        }
      }
      if (nestedContent) {
        nestedBlocks.push(`  ${key} {
${nestedContent}  }`);
      }
    } else {
      if (value != null) {
        baseDeclarations.push(`  ${camelToKebab(key)}: ${value};`);
      }
    }
  }
  let css = "";
  if (preludeAtRules.length > 0) {
    css += preludeAtRules.join("\n");
  }
  if (selector && (baseDeclarations.length > 0 || nestedBlocks.length > 0)) {
    css += (css ? "\n" : "") + `${selector} {
`;
    if (baseDeclarations.length > 0) {
      css += baseDeclarations.join("\n") + "\n";
    }
    if (nestedBlocks.length > 0) {
      css += nestedBlocks.join("\n") + "\n";
    }
    css += "}";
  }
  if (atRules.length > 0) {
    css += (css ? "\n" : "") + atRules.join("\n");
  }
  return css;
}
function indent(text, spaces) {
  let pad = " ".repeat(spaces);
  return text.split("\n").map((line) => line.length ? pad + line : line).join("\n");
}
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function keyframesBodyToCss(frames) {
  if (!isRecord(frames))
    return "";
  let blocks = [];
  for (let [frameSelector, frameValue] of Object.entries(frames)) {
    if (!isRecord(frameValue)) {
      continue;
    }
    let declarations = [];
    for (let [prop, propValue] of Object.entries(frameValue)) {
      if (propValue == null)
        continue;
      if (isComplexSelector(prop))
        continue;
      declarations.push(`  ${camelToKebab(prop)}: ${propValue};`);
    }
    if (declarations.length > 0) {
      blocks.push(`${frameSelector} {
${declarations.join("\n")}
}`);
    } else {
      blocks.push(`${frameSelector} {
}`);
    }
  }
  return blocks.join("\n");
}
function atRuleBodyToCss(styles) {
  let declarations = [];
  let nested = [];
  for (let [key, value] of Object.entries(styles)) {
    if (isComplexSelector(key)) {
      if (key.startsWith("@")) {
        let inner = atRuleBodyToCss(value);
        if (inner.trim().length > 0) {
          nested.push(`${key} {
${indent(inner, 2)}
}`);
        } else {
          nested.push(`${key} {
}`);
        }
      } else {
        continue;
      }
    } else {
      if (value != null) {
        declarations.push(`  ${camelToKebab(key)}: ${value};`);
      }
    }
  }
  let body = "";
  if (declarations.length > 0) {
    body += declarations.join("\n");
  }
  if (nested.length > 0) {
    body += (body ? "\n" : "") + nested.join("\n");
  }
  return body;
}
function processStyle(styleObj, styleCache2) {
  if (Object.keys(styleObj).length === 0) {
    return { className: "", css: "" };
  }
  let hash = hashStyle(styleObj);
  let className = `rmx-${hash}`;
  let cached = styleCache2.get(hash);
  if (cached) {
    return cached;
  }
  let css = styleToCss(styleObj, `.${className}`);
  let result = { className, css };
  styleCache2.set(hash, result);
  return result;
}

// node_modules/@remix-run/style/dist/lib/stylesheet.js
function createStyleManager(layer = "rmx") {
  let stylesheet = new CSSStyleSheet();
  document.adoptedStyleSheets.push(stylesheet);
  let counts = /* @__PURE__ */ new Map();
  let inserted = /* @__PURE__ */ new Set();
  function has(className) {
    return counts.has(className);
  }
  function insert2(className, rule) {
    if (inserted.has(className))
      return;
    inserted.add(className);
    stylesheet.insertRule(`@layer ${layer} { ${rule} }`);
  }
  function remove2(className) {
  }
  return { insert: insert2, remove: remove2, has };
}

// node_modules/@remix-run/dom/dist/lib/vdom.js
var fixmeIdCounter = 0;
var TEXT_NODE = Symbol("TEXT_NODE");
var SVG_NS = "http://www.w3.org/2000/svg";
var XLINK_NS = "http://www.w3.org/1999/xlink";
var XML_NS = "http://www.w3.org/XML/1998/namespace";
var [connect, createConnectEvent] = createEventType("rmx:connect");
var [disconnect, createDisconnectEvent] = createEventType("rmx:disconnect");
var styleCache = /* @__PURE__ */ new Map();
var styleManager = typeof window !== "undefined" ? createStyleManager() : null;
function createScheduler() {
  let scheduled = /* @__PURE__ */ new Map();
  let tasks = [];
  function ancestorIsScheduled(vnode, batch) {
    let current = vnode._parent;
    while (current) {
      if (isCommittedComponentNode(current) && batch.has(current))
        return true;
      current = current._parent;
    }
    return false;
  }
  return {
    enqueue(vnode, domParent, anchor) {
      scheduled.set(vnode, [domParent, anchor]);
      queueMicrotask(() => this.dequeue());
    },
    enqueueTasks(newTasks) {
      tasks.push(...newTasks);
      queueMicrotask(() => this.dequeue());
    },
    dequeue() {
      let batch = new Map(scheduled);
      scheduled.clear();
      if (batch.size > 0) {
        let vnodes = Array.from(batch);
        for (let [vnode, [domParent, anchor]] of vnodes) {
          if (ancestorIsScheduled(vnode, batch))
            continue;
          let handle = vnode._handle;
          let curr = vnode._content;
          let vParent = vnode._parent;
          renderComponent(handle, curr, vnode, domParent, handle.frame, this, vParent, anchor);
        }
      }
      if (tasks.length > 0) {
        for (let task of tasks) {
          task();
        }
        tasks = [];
      }
    }
  };
}
var ROOT_VNODE = Symbol("ROOT_VNODE");
function createRoot(container, options = {}) {
  let root = null;
  let frameStub = options.frame ?? createFrameHandle();
  let scheduler = options.scheduler ?? createScheduler();
  let hydrationCursor = container.innerHTML.trim() !== "" ? container.firstChild : void 0;
  return {
    render(element) {
      let vnode = toVNode(element);
      let vParent = { type: ROOT_VNODE };
      diffVNodes(root, vnode, container, frameStub, scheduler, vParent, void 0, hydrationCursor);
      root = vnode;
      hydrationCursor = void 0;
    },
    remove() {
      root = null;
    },
    flush() {
      scheduler.dequeue();
    }
  };
}
function flatMapChildrenToVNodes(node) {
  return "children" in node.props ? Array.isArray(node.props.children) ? node.props.children.flat(Infinity).map(toVNode) : [toVNode(node.props.children)] : [];
}
function toVNode(node) {
  if (node === null || node === void 0 || typeof node === "boolean") {
    return { type: TEXT_NODE, _text: "" };
  }
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") {
    return { type: TEXT_NODE, _text: String(node) };
  }
  if (Array.isArray(node)) {
    return { type: Fragment, _children: node.flat(Infinity).map(toVNode) };
  }
  if (node.type === Fragment) {
    return { type: Fragment, _children: flatMapChildrenToVNodes(node) };
  }
  if (node.type === Catch) {
    return {
      type: Catch,
      _fallback: node.props.fallback,
      _children: flatMapChildrenToVNodes(node)
    };
  }
  if (isRemixElement(node)) {
    let children = flatMapChildrenToVNodes(node);
    return { type: node.type, props: node.props, _children: children };
  }
  invariant(false, "Unexpected RemixNode");
}
function diffVNodes(curr, next, domParent, frame, scheduler, vParent, anchor, rootCursor) {
  next._parent = vParent;
  if (curr === null) {
    insert(next, domParent, frame, scheduler, vParent, anchor, rootCursor);
    return;
  }
  if (curr.type !== next.type) {
    replace(curr, next, domParent, frame, scheduler, vParent, anchor);
    return;
  }
  if (isCommittedTextNode(curr) && isTextNode(next)) {
    diffText(curr, next, scheduler, vParent);
    return;
  }
  if (isCommittedHostNode(curr) && isHostNode(next)) {
    diffHost(curr, next, domParent, frame, scheduler, vParent);
    return;
  }
  if (isCommittedComponentNode(curr) && isComponentNode(next)) {
    diffComponent(curr, next, frame, scheduler, domParent, vParent);
    return;
  }
  if (isFragmentNode(curr) && isFragmentNode(next)) {
    diffChildren(curr._children, next._children, domParent, frame, scheduler, vParent, void 0, anchor);
    return;
  }
  if (isCatchNode(curr) && isCatchNode(next)) {
    diffCatch(curr, next, domParent, frame, scheduler, vParent);
    return;
  }
  if (curr.type === Frame && next.type === Frame) {
    throw new Error("TODO: Frame diff not implemented");
  }
  invariant(false, "Unexpected diff case");
}
function diffCatch(curr, next, domParent, frame, scheduler, vParent) {
  if (curr._tripped) {
    replace(curr, next, domParent, frame, scheduler, vParent);
    return;
  }
  let added = [];
  try {
    for (let i = 0; i < curr._children.length; i++) {
      let child = curr._children[i];
      diffVNodes(child, next._children[i], domParent, frame, scheduler, vParent);
      added.unshift(child);
    }
    commitCatch(curr, { _parent: vParent, _tripped: false, _added: added });
  } catch (e) {
    for (let child of added) {
      remove(child, domParent, scheduler);
    }
    let fallbackNode = getCatchFallback(next, e);
    let anchor = findFirstDomAnchor(curr) || findNextSiblingDomAnchor(curr, vParent) || void 0;
    insert(fallbackNode, domParent, frame, scheduler, vParent, anchor);
    commitCatch(curr, { _parent: vParent, _tripped: true, _added: [fallbackNode] });
    dispatchError(e);
  }
}
function replace(curr, next, domParent, frame, scheduler, vParent, anchor) {
  anchor = anchor || findFirstDomAnchor(curr) || findNextSiblingDomAnchor(curr, vParent) || void 0;
  insert(next, domParent, frame, scheduler, vParent, anchor);
  remove(curr, domParent, scheduler);
}
function diffHost(curr, next, domParent, frame, scheduler, vParent) {
  diffChildren(curr._children, next._children, curr._dom, frame, scheduler, next);
  diffHostProps(curr.props, next.props, curr._dom);
  let extras = { _dom: curr._dom, _parent: vParent, _events: curr._events };
  commitHost(next, extras, scheduler, domParent, frame);
  return;
}
function diffCssProp(curr, next, dom2) {
  let prevClassName = curr.css ? processStyle(curr.css, styleCache).className : "";
  let { className, css } = next.css ? processStyle(next.css, styleCache) : { className: "", css: "" };
  if (prevClassName === className)
    return;
  if (prevClassName) {
    dom2.classList.remove(prevClassName);
    styleManager.remove(prevClassName);
  }
  if (css && className) {
    dom2.classList.add(className);
    styleManager.insert(className, css);
  }
}
function diffHostProps(curr, next, dom2) {
  let isSvg = dom2.namespaceURI === SVG_NS;
  if (next.css || curr.css) {
    diffCssProp(curr, next, dom2);
  }
  for (let name in curr) {
    if (isFrameworkProp(name))
      continue;
    if (!(name in next) || next[name] == null) {
      let { ns, attr } = normalizePropName(name, isSvg);
      if (ns)
        dom2.removeAttributeNS(ns, attr);
      else
        dom2.removeAttribute(attr);
    }
  }
  for (let name in next) {
    if (isFrameworkProp(name))
      continue;
    let nextValue = next[name];
    if (nextValue == null)
      continue;
    let prevValue = curr[name];
    if (prevValue !== nextValue) {
      let { ns, attr } = normalizePropName(name, isSvg);
      if (attr === "style" && typeof nextValue === "object" && nextValue && !Array.isArray(nextValue)) {
        dom2.setAttribute("style", serializeStyleObject(nextValue));
      } else {
        let value = String(nextValue);
        if (ns)
          dom2.setAttributeNS(ns, attr, nextValue);
        else
          dom2.setAttribute(attr, value);
      }
    }
  }
}
function isCommittedCatchNode(node) {
  return isCatchNode(node) && node._added != void 0 && node._tripped != null;
}
function isComponentNode(node) {
  return typeof node.type === "function" && node.type !== Frame;
}
function isCommittedComponentNode(node) {
  return isComponentNode(node) && node._content !== void 0;
}
function isFrameworkProp(name) {
  return name === "children" || name === "key" || name === "on" || name === "css";
}
var NUMERIC_CSS_PROPS = /* @__PURE__ */ new Set([
  "z-index",
  "opacity",
  "flex-grow",
  "flex-shrink",
  "flex-order",
  "grid-area",
  "grid-row",
  "grid-column",
  "font-weight",
  "line-height",
  "order",
  "orphans",
  "widows",
  "zoom",
  "columns",
  "column-count"
]);
function serializeStyleObject(style) {
  let parts = [];
  for (let [key, value] of Object.entries(style)) {
    if (value == null)
      continue;
    if (typeof value === "boolean")
      continue;
    if (typeof value === "number" && !Number.isFinite(value))
      continue;
    let cssKey = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    let shouldAppendPx = typeof value === "number" && value !== 0 && !NUMERIC_CSS_PROPS.has(cssKey) && !cssKey.startsWith("--");
    let cssValue = shouldAppendPx ? `${value}px` : Array.isArray(value) ? value.join(", ") : String(value);
    parts.push(`${cssKey}: ${cssValue};`);
  }
  return parts.join(" ");
}
function isSvgContext(vParent) {
  let current = vParent;
  while (current) {
    if (typeof current.type === "string") {
      if (current.type === "foreignObject")
        return false;
      if (current.type === "svg")
        return true;
    }
    current = current._parent;
  }
  return false;
}
function normalizePropName(name, isSvg) {
  if (name.startsWith("aria-") || name.startsWith("data-"))
    return { attr: name };
  if (!isSvg) {
    if (name === "className")
      return { attr: "class" };
    if (name === "htmlFor")
      return { attr: "for" };
    if (name === "tabIndex")
      return { attr: "tabindex" };
    if (name === "acceptCharset")
      return { attr: "accept-charset" };
    if (name === "httpEquiv")
      return { attr: "http-equiv" };
    return { attr: name.toLowerCase() };
  }
  if (name === "xlinkHref")
    return { ns: XLINK_NS, attr: "xlink:href" };
  if (name === "xmlLang")
    return { ns: XML_NS, attr: "xml:lang" };
  if (name === "xmlSpace")
    return { ns: XML_NS, attr: "xml:space" };
  if (name === "viewBox" || name === "preserveAspectRatio" || name === "gradientUnits" || name === "gradientTransform" || name === "patternUnits" || name === "patternTransform" || name === "clipPathUnits" || name === "maskUnits" || name === "maskContentUnits") {
    return { attr: name };
  }
  return { attr: camelToKebab2(name) };
}
function camelToKebab2(input) {
  return input.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/_/g, "-").toLowerCase();
}
function diffText(curr, next, scheduler, vParent) {
  if (curr._text !== next._text) {
    curr._dom.textContent = next._text;
  }
  commitText(next, { _dom: curr._dom, _parent: vParent });
}
function logHydrationMismatch(...msg) {
  console.error("Hydration mismatch:", ...msg);
}
function insert(node, domParent, frame, scheduler, vParent, anchor, cursor) {
  node._parent = vParent;
  cursor = skipComments(cursor ?? null);
  let doInsert = anchor ? (dom2) => domParent.insertBefore(dom2, anchor) : (dom2) => domParent.appendChild(dom2);
  if (isTextNode(node)) {
    if (cursor instanceof Text) {
      commitText(node, { _dom: cursor, _parent: vParent });
      if (cursor.data !== node._text) {
        logHydrationMismatch("text mismatch", cursor.data, node._text);
        cursor.data = node._text;
      }
      return cursor.nextSibling;
    }
    let dom2 = document.createTextNode(node._text);
    commitText(node, { _dom: dom2, _parent: vParent });
    doInsert(dom2);
    return cursor;
  }
  if (isHostNode(node)) {
    if (cursor instanceof Element) {
      if (cursor.tagName.toLowerCase() === node.type) {
        diffHostProps({}, node.props, cursor);
        commitHost(node, { _dom: cursor, _parent: vParent }, scheduler, domParent, frame);
        let childCursor = cursor.firstChild;
        let excess = diffChildren(null, node._children, cursor, frame, scheduler, node, childCursor);
        if (excess) {
          logHydrationMismatch("excess", excess);
        }
        return cursor.nextSibling;
      } else {
        logHydrationMismatch("tag", cursor.tagName.toLowerCase(), node.type);
        cursor.remove();
        cursor = void 0;
      }
    }
    let inSvg = isSvgContext(vParent) || node.type === "svg";
    let dom2 = inSvg ? document.createElementNS(SVG_NS, node.type) : document.createElement(node.type);
    diffHostProps({}, node.props, dom2);
    diffChildren(null, node._children, dom2, frame, scheduler, node);
    commitHost(node, { _dom: dom2, _parent: vParent }, scheduler, domParent, frame);
    doInsert(dom2);
    return cursor;
  }
  if (isFragmentNode(node)) {
    for (let child of node._children) {
      cursor = insert(child, domParent, frame, scheduler, vParent, anchor, cursor);
    }
    return cursor;
  }
  if (isCatchNode(node)) {
    let added = [];
    try {
      for (let child of node._children) {
        insert(child, domParent, frame, scheduler, node, anchor);
        added.unshift(child);
      }
      commitCatch(node, { _parent: vParent, _tripped: false, _added: added });
    } catch (e) {
      let fallback = getCatchFallback(node, e);
      for (let child of added) {
        remove(child, domParent, scheduler);
      }
      insert(fallback, domParent, frame, scheduler, node, anchor);
      commitCatch(node, { _parent: vParent, _tripped: true, _added: [fallback] });
      dispatchError(e);
    }
    return;
  }
  if (isComponentNode(node)) {
    diffComponent(null, node, frame, scheduler, domParent, vParent, anchor, cursor);
    return cursor;
  }
  if (node.type === Frame) {
    throw new Error("TODO: Frame insert not implemented");
  }
  if (node.type === Catch) {
    throw new Error("TODO: Catch insert not implemented");
  }
  invariant(false, "Unexpected node type");
}
function renderComponent(handle, currContent, next, domParent, frame, scheduler, vParent, anchor, cursor) {
  let normalizedOn = next.props.on ? Array.isArray(next.props.on) ? next.props.on : [next.props.on] : void 0;
  let props = normalizedOn ? { ...next.props, on: normalizedOn } : next.props;
  let [element, tasks] = handle.render(props);
  let content = toVNode(element);
  diffVNodes(currContent, content, domParent, frame, scheduler, next, anchor, cursor);
  let committed = commitComponent(next, { _content: content, _handle: handle, _parent: vParent });
  handle.setScheduleUpdate(() => {
    scheduler.enqueue(committed, domParent, anchor);
  });
  scheduler.enqueueTasks(tasks);
}
function diffComponent(curr, next, frame, scheduler, domParent, vParent, anchor, cursor) {
  if (curr === null) {
    next._handle = createComponent({
      id: String(++fixmeIdCounter),
      frame,
      type: next.type,
      raise: (error) => {
        raise(error, next, domParent, frame, scheduler);
      },
      getContext: (type) => {
        return findContextFromAncestry(vParent, type);
      }
    });
    renderComponent(next._handle, null, next, domParent, frame, scheduler, vParent, anchor, cursor);
    return;
  }
  next._handle = curr._handle;
  let { _content, _handle } = curr;
  renderComponent(_handle, _content, next, domParent, frame, scheduler, vParent, anchor, cursor);
}
function findContextFromAncestry(node, type) {
  let current = node;
  while (current) {
    if (current.type === type && isComponentNode(current)) {
      return current._handle.getContextValue();
    }
    current = current._parent;
  }
  return void 0;
}
function remove(node, domParent, scheduler) {
  if (isCommittedTextNode(node)) {
    domParent.removeChild(node._dom);
    return;
  }
  if (isCommittedHostNode(node)) {
    node._dom.dispatchEvent(createDisconnectEvent({ bubbles: false }));
    domParent.removeChild(node._dom);
    let _events = node._events;
    if (_events) {
      scheduler.enqueueTasks([() => _events.cleanup()]);
    }
    return;
  }
  if (isFragmentNode(node)) {
    for (let child of node._children) {
      remove(child, domParent, scheduler);
    }
    return;
  }
  if (isCommittedComponentNode(node)) {
    remove(node._content, domParent, scheduler);
    let tasks = node._handle.remove();
    scheduler.enqueueTasks(tasks);
    return;
  }
  if (isFragmentNode(node)) {
    for (let child of node._children) {
      remove(child, domParent, scheduler);
    }
    return;
  }
  if (isCommittedCatchNode(node)) {
    for (let child of node._added) {
      remove(child, domParent, scheduler);
    }
    return;
  }
}
function diffChildren(curr, next, domParent, frame, scheduler, vParent, cursor, anchor) {
  if (curr === null) {
    for (let node of next) {
      cursor = insert(node, domParent, frame, scheduler, vParent, anchor, cursor);
    }
    return cursor;
  }
  let currLength = curr.length;
  let nextLength = next.length;
  for (let i = 0; i < nextLength; i++) {
    let currentNode = i < currLength ? curr[i] : null;
    diffVNodes(currentNode, next[i], domParent, frame, scheduler, vParent, anchor, cursor);
  }
  if (currLength > nextLength) {
    for (let i = nextLength; i < currLength; i++) {
      let node = curr[i];
      if (node)
        remove(node, domParent, scheduler);
    }
  }
}
function commitText(node, extras) {
  return Object.assign(node, extras);
}
function commitComponent(node, extras) {
  return Object.assign(node, extras);
}
function commitCatch(node, extras) {
  return Object.assign(node, extras);
}
function commitHost(node, extras, scheduler, domParent, frame) {
  let _dom = extras._dom;
  let _events = extras._events || events(_dom);
  let on = node.props.on ? Array.isArray(node.props.on) ? node.props.on : [node.props.on] : [];
  let raiseError = (error) => raise(error, node, domParent, frame, scheduler);
  let wrapped = wrapEvents(on, raiseError);
  scheduler.enqueueTasks([() => _events.on(wrapped)]);
  if (!_dom.isConnected) {
    scheduler.enqueueTasks([() => _dom.dispatchEvent(createConnectEvent({ bubbles: false }))]);
  }
  extras._events = _events;
  return Object.assign(node, extras);
}
function dispatchError(error) {
}
function getCatchFallback(vnode, error) {
  let content = typeof vnode._fallback === "function" ? vnode._fallback(error) : vnode._fallback;
  return toVNode(content);
}
function raise(error, descendant, domParent, frame, scheduler) {
  let catchBoundary = findCatchBoundary(descendant);
  if (catchBoundary) {
    let content = getCatchFallback(catchBoundary, error);
    let anchor = findFirstDomAnchor(catchBoundary) || findNextSiblingDomAnchor(catchBoundary, catchBoundary._parent) || void 0;
    insert(content, domParent, frame, scheduler, catchBoundary, anchor);
    for (let child of catchBoundary._added) {
      remove(child, domParent, scheduler);
    }
    commitCatch(catchBoundary, { _tripped: true, _added: [content] });
  } else {
    dispatchError(error);
  }
}
function findCatchBoundary(vnode) {
  let current = vnode;
  while (current) {
    if (isCommittedCatchNode(current))
      return current;
    current = current._parent;
  }
  return null;
}
function wrapEvents(on, raise2) {
  if (!Array.isArray(on))
    on = [on];
  return on.map((descriptor) => {
    let handler = descriptor.handler;
    Object.assign(descriptor, {
      handler: (event, signal) => {
        try {
          return handler(event, signal);
        } catch (error) {
          raise2(error);
        }
      }
    });
    return descriptor;
  });
}
function isFragmentNode(node) {
  return node.type === Fragment;
}
function isCatchNode(node) {
  return node.type === Catch;
}
function isTextNode(node) {
  return node.type === TEXT_NODE;
}
function isCommittedTextNode(node) {
  return isTextNode(node) && node._dom instanceof Text;
}
function isHostNode(node) {
  return typeof node.type === "string";
}
function isCommittedHostNode(node) {
  return isHostNode(node) && node._dom instanceof Element;
}
function isRemixElement(node) {
  return typeof node === "object" && node !== null && "$rmx" in node;
}
function findFirstDomAnchor(node) {
  if (!node)
    return null;
  if (isCommittedTextNode(node))
    return node._dom;
  if (isCommittedHostNode(node))
    return node._dom;
  if (isCommittedComponentNode(node))
    return findFirstDomAnchor(node._content);
  if (isFragmentNode(node)) {
    for (let child of node._children) {
      let dom2 = findFirstDomAnchor(child);
      if (dom2)
        return dom2;
    }
  }
  if (isCommittedCatchNode(node)) {
    for (let child of node._added) {
      let dom2 = findFirstDomAnchor(child);
      if (dom2)
        return dom2;
    }
  }
  return null;
}
function findNextSiblingDomAnchor(curr, vParent) {
  if (!vParent || !Array.isArray(vParent._children))
    return null;
  let children = vParent._children;
  let idx = children.indexOf(curr);
  if (idx === -1)
    return null;
  for (let i = idx + 1; i < children.length; i++) {
    let dom2 = findFirstDomAnchor(children[i]);
    if (dom2)
      return dom2;
  }
  return null;
}
function skipComments(cursor) {
  while (cursor && cursor.nodeType === Node.COMMENT_NODE) {
    cursor = cursor.nextSibling;
  }
  return cursor;
}

// node_modules/@remix-run/dom/dist/lib/frame.js
var TOP_FRAME = Symbol("TOP_FRAME");
var defaultInit = {
  loadModule: async () => {
    throw new Error("loadModule not implemented");
  },
  pendingHydrationRoots: /* @__PURE__ */ new Map(),
  src: "/",
  scheduler: createScheduler(),
  resolveFrame: async () => {
    throw new Error("resolveFrame not implemented");
  }
};

// node_modules/@remix-run/dom/dist/jsx-runtime.js
function jsx(type, props, key) {
  return jsxAdapter(type, props, key);
}
function jsxAdapter(type, props, key) {
  if (key !== void 0) {
    props = { ...props, key };
  }
  return createElement(type, props);
}

// src/app.tsx
function App() {
  return () => /* @__PURE__ */ jsx("main", { style: { display: "grid", placeItems: "center", height: "100vh", gap: 16 }, children: /* @__PURE__ */ jsx("h1", { children: "Remix 3 Minimal" }) });
}
var mount = document.getElementById("app");
createRoot(mount).render(/* @__PURE__ */ jsx(App, {}));
//# sourceMappingURL=app.js.map
