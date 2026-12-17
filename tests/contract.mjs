import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { createBlocksSystem, system as singleton } from "../blocks.system.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const sourcePath = resolve(root, "blocks.system.mjs");
const minPath = resolve(root, "blocks.system.min.mjs");
const source = await readFile(sourcePath, "utf8");
const minified = await readFile(minPath, "utf8");

assert.doesNotMatch(source, /vanilla\.waves|p5\.waves|VanillaWaves|WavesLoader|P5WindowSketches|\bWEL\b/, "the core must not know a local runtime");
assert.ok(["attach", "setGrid", "compact", "fitHeight", "add", "exportLayout", "restoreLayout", "register", "registerAdapter", "mount", "unmount"]
  .every(function (name) { return typeof singleton[name] === "function"; }), "the approved public API is incomplete");
assert.equal(singleton.layout, "free", "free layout must remain the dependency-free default");
assert.equal("snap" in singleton, false, "snap must not remain as a second layout switch");
assert.equal("placement" in singleton, false, "placement must not remain as a second layout switch");
assert.equal(singleton.columns, 1, "grid columns must be readable from the default system");
assert.equal(singleton.rows, 1, "grid rows must be readable from the default system");
assert.equal(singleton.draggable, true, "dragging must be enabled by default");
assert.equal(singleton.resizable, false, "interactive resizing must remain opt-in");
assert.equal(singleton.font, null, "external fonts must remain opt-in");
assert.equal(singleton.variant, "regular", "visual variants must be regular by default; random is a deliberate choice");
assert.deepEqual(singleton.variants, ["regular", "inverse"], "only the monochrome library variants must be discoverable");
assert.deepEqual(singleton.colorArray, [], "the library must not choose a color palette for the consumer");
assert.equal(singleton.colorVariation, 0, "automatic color variation must remain opt-in");
assert.equal(singleton.inversionVariation, 1 / 3, "automatic inversion must preserve the existing one-in-three monochrome distribution");
assert.equal("colorVary" in singleton, false, "the abbreviated colorVary name must leave the public API");
assert.deepEqual(singleton.labels, {
  move: "move with the arrow keys",
  moved: "{title}: position {position} of {total}",
  resize: "resize",
  restore: "restore",
  minimize: "minimize",
  dock: "close to the dock",
  dockRail: "dock",
  undock: "return from the dock",
  pin: "pin as favorite",
  unpin: "remove as favorite",
  pinnedStaysVisible: "a favorite stays visible; remove the star first",
  close: "close",
  copy: "copy content",
  copied: "content copied",
  copyFailed: "copy failed",
  reset: "reset layout",
  resetTitle: "restore the order, the favorites and the docked blocks",
  searchCount: "{total} blocks",
  searchHits: "{hits} of {total} blocks, best match first",
  searchNone: "no block found for “{query}”"
}, "the environment-neutral singleton must expose English UI labels");

const minUrl = pathToFileURL(minPath);
minUrl.searchParams.set("parity", Date.now());
const { createBlocksSystem: createMinBlocksSystem, system: minSingleton } = await import(minUrl.href);
assert.deepEqual(Object.keys(minSingleton).sort(), Object.keys(singleton).sort(), "source and minified API must match");
assert.ok(minified.length < source.length, "the minified module must be smaller than the source");

let adapterUnmounts = 0;
const local = createBlocksSystem({ catalogUrl: "https://example.test/catalog.html", layout: "fixed-grid", variant: "random", random: () => 0.99 });
const adapterRegistration = local.registerAdapter("html", {
  mount({ host, settings }) {
    const node = document.createElement("p");
    node.setAttribute("data-value", settings.value || "mounted");
    host.appendChild(node);
    return node;
  },
  unmount() { adapterUnmounts += 1; },
  snippet({ block }) { return block.markup; }
}, { replace: true });
const blockRegistration = local.register({
  id: "plain-html",
  label: "plain html",
  adapter: "html",
  medium: "html",
  markup: "<p>test</p>"
});

assert.equal(adapterRegistration, local, "registerAdapter must remain chainable on the public system");
assert.equal(blockRegistration, local, "register must remain chainable on the public system");
assert.equal(local.get("plain-html").markup, "<p>test</p>", "free block data must be preserved");
assert.deepEqual(local.listAdapters(), ["html"], "a consumer adapter must be able to replace the built-in html adapter");
assert.equal(local.list({ medium: "html" }).length, 1, "content type must be filterable");
assert.equal(local.address("plain-html"), "https://example.test/catalog.html?block=plain-html", "addresses use the block parameter");
assert.equal(local.snippet("plain-html"), "<p>test</p>", "snippet requests must stay inside the registered catalog");
const isolated = createBlocksSystem();
assert.equal(isolated.get("plain-html"), null, "each system must own an isolated catalog");
assert.deepEqual(isolated.listAdapters(), ["html"], "each system must ship only the built-in html adapter; consumer adapters must not leak between systems");

local.register({ id: "hub-detail", adapter: "html", url: "praktische-info.html" });
assert.equal(
  local.address("hub-detail"),
  "https://example.test/praktische-info.html?block=hub-detail",
  "a relative block url must resolve against the catalog base"
);
local.register({ id: "extern-detail", adapter: "html", url: "https://elders.test/pagina.html" });
assert.equal(
  local.address("extern-detail"),
  "https://elders.test/pagina.html?block=extern-detail",
  "a block that names its own page must be addressed on that page"
);
local.register({ id: "met-component", adapter: "html", url: "https://elders.test/pagina.html?component=kaart" });
assert.equal(
  local.address("met-component"),
  "https://elders.test/pagina.html?component=kaart&block=met-component",
  "a consumer-owned block url must keep its own query parameters"
);
const headless = createBlocksSystem();
headless.register({ id: "los", adapter: "html", url: "https://example.test/detail.html", markup: "<p>los</p>" });
assert.equal(
  headless.address("los"),
  "https://example.test/detail.html?block=los",
  "an absolute block url must not require a catalogUrl or a window"
);
assert.equal(headless.snippet("los"), "<p>los</p>", "a markup definition must snippet on the built-in html adapter");
headless.register({ id: "zwevend", adapter: "html", url: "detail.html" });
assert.throws(function () { headless.address("zwevend"); }, /catalogUrl/, "a relative block url without any base must fail with the catalogUrl error");
headless.register({ id: "zonder-markup", adapter: "html" });
assert.throws(function () { headless.snippet("zonder-markup"); }, /markup-string/, "the built-in html adapter must reject definitions without markup");
assert.throws(function () { local.setGrid(0, 2); }, /positieve gehele/, "invalid grids must fail early");

class TestStyle {
  constructor() { this.values = new Map(); }
  setProperty(name, value) { this.values.set(name, String(value)); }
  removeProperty(name) { this.values.delete(name); }
  getPropertyValue(name) { return this.values.get(name) || ""; }
}

class TestElement {
  constructor() {
    this.attributes = new Map();
    this.children = [];
    this.classList = { add() {}, remove() {} };
    this.listeners = new Map();
    this.parentElement = null;
    this.parentNode = null;
    this.style = new TestStyle();
  }
  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }
  removeEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    this.listeners.set(type, listeners.filter((item) => item !== listener));
  }
  dispatchEvent(event) {
    for (const listener of this.listeners.get(event.type) || []) listener.call(this, event);
    return true;
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  matches(selector) {
    if (selector !== ".blocks-system-object") return false;
    return String(this.className || "").split(/\s+/).includes("blocks-system-object");
  }
  querySelectorAll(selector) {
    if (selector !== 'link[rel="stylesheet"]') return [];
    return this.children.filter((child) => child.getAttribute("rel") === "stylesheet");
  }
  appendChild(child) {
    // Zoals de echte DOM: een node verhuist, hij wordt niet gekopieerd.
    if (child.parentElement && child.parentElement !== this) child.parentElement.removeChild(child);
    const currentIndex = this.children.indexOf(child);
    if (currentIndex >= 0) this.children.splice(currentIndex, 1);
    child.parentElement = this;
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child, reference) {
    if (child.parentElement && child.parentElement !== this) child.parentElement.removeChild(child);
    const currentIndex = this.children.indexOf(child);
    if (currentIndex >= 0) this.children.splice(currentIndex, 1);
    const referenceIndex = reference ? this.children.indexOf(reference) : -1;
    child.parentElement = this;
    child.parentNode = this;
    this.children.splice(referenceIndex >= 0 ? referenceIndex : this.children.length, 0, child);
    return child;
  }
  contains(node) {
    return this === node || this.children.some((child) =>
      child === node || (typeof child.contains === "function" && child.contains(node))
    );
  }
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index < 0) throw new Error("child not found");
    this.children.splice(index, 1);
    child.parentElement = null;
    child.parentNode = null;
    return child;
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.removeChild(this);
  }
}

globalThis.Element = TestElement;
globalThis.document = {
  documentElement: { lang: "en" },
  head: new TestElement(),
  createElement() { return new TestElement(); },
  querySelector() { return null; }
};

const transcluded = createBlocksSystem({ variant: "regular" });
const transcludedField = new TestElement();
transcluded.attach(transcludedField);
const describedBlock = transcluded.add("<p>Het dagverloop.</p>", { id: "dagverloop", title: "DAGVERLOOP" });
const describedDefinition = describedBlock.describe({ url: "https://example.test/praktische-info.html" });
assert.deepEqual(describedDefinition, {
  id: "dagverloop",
  adapter: "html",
  label: "DAGVERLOOP",
  markup: "<p>Het dagverloop.</p>",
  url: "https://example.test/praktische-info.html"
}, "a live add() block must describe itself as a registerable html definition");
assert.equal("url" in describedBlock.describe({ url: "" }), false, "an empty describe url must behave as an absent url");
const hub = createBlocksSystem({
  catalogUrl: "https://example.test/kaart.html",
  blocks: JSON.parse(JSON.stringify([describedDefinition]))
});
assert.equal(
  hub.snippet("dagverloop"),
  "<p>Het dagverloop.</p>",
  "a described block must snippet on another page without a consumer adapter"
);
assert.equal(
  hub.address("dagverloop"),
  "https://example.test/praktische-info.html?block=dagverloop",
  "a described block must deep-link to the page it lives on"
);
const hubHost = new TestElement();
const hubNode = await hub.mount("dagverloop", hubHost);
assert.equal(hubNode.innerHTML, "<p>Het dagverloop.</p>", "the built-in html adapter must mount markup into a host");
assert.equal(hubHost.getAttribute("data-block-mounted"), "dagverloop", "the host must record the mounted block");

const automaticIds = createBlocksSystem({ variant: "regular" });
automaticIds.attach(new TestElement());
automaticIds.add("<p>explicit</p>", { id: "block-1" });
assert.equal(automaticIds.add("<p>automatic</p>").id, "block-2", "automatic ids must skip ids already claimed explicitly");
assert.throws(
  function () { automaticIds.add("<p>empty</p>", { id: "" }); },
  /Ongeldig block-id/,
  "an explicitly empty id must be rejected instead of silently generated"
);

const configured = createBlocksSystem({
  layout: "fixed-grid",
  draggable: false,
  variant: "regular",
  colorArray: ["yellow", "blue", "yellow"],
  colorVariation: 0.2,
  inversionVariation: 0.5,
  blockDefaults: {
    menu: { close: true, minimize: true }
  }
});
assert.equal(configured.layout, "fixed-grid", "one immutable layout mode must configure the system");
assert.throws(function () { configured.layout = "flow-grid"; }, TypeError, "layout mode must remain immutable after creation");
assert.equal(configured.draggable, false, "dragging must be configurable when a system is created");
assert.deepEqual(configured.colorArray, ["yellow", "blue"], "creation-time color arrays must normalize and deduplicate CSS colors");
assert.equal(configured.colorVariation, 0.2, "creation-time color variation must remain readable");
assert.equal(configured.inversionVariation, 0.5, "creation-time inversion variation must remain readable");
const configuredField = new TestElement();
configured.attach(configuredField);
const defaultMenuBlock = configured.add("<p>default menu</p>", {
  id: "default-menu",
  title: "default menu"
});
assert.equal(defaultMenuBlock.element.children[0].children[0].textContent, "default menu", "an automatic menu must use the block title");
assert.equal(defaultMenuBlock.element.children[0].children[1].children.length, 3, "explicit minimize and close controls must augment the standard dock control");
assert.equal(defaultMenuBlock.element.children[0].children[0].tabIndex, -1, "an initially locked system must keep automatic menu handles outside the tab order");
assert.equal(defaultMenuBlock.element.children[0].getAttribute("role"), null, "a menu containing action buttons must remain a structural header");
const untitledMenuBlock = configured.add("<p>untitled menu</p>", {
  id: "untitled-menu"
});
assert.equal(
  untitledMenuBlock.element.children[0].children[0].textContent,
  "",
  "an omitted title must not turn the block id into visible menu text"
);
assert.match(
  untitledMenuBlock.element.children[0].children[1].children[2].getAttribute("aria-label"),
  /untitled-menu.*close/,
  "an untitled menu must retain the id as its accessible action name"
);
const overriddenMenuBlock = configured.add("<p>overridden menu</p>", {
  id: "overridden-menu",
  title: "overridden menu",
  menu: { minimize: false }
});
assert.equal(overriddenMenuBlock.element.children[0].children[1].children.length, 2, "a local menu override must inherit dock and close while disabling minimize");
const copiedMenuBlock = configured.add("<p>copied menu</p>", {
  id: "copied-menu",
  title: "copied menu",
  menu: { minimize: false, close: false, copy: true }
});
assert.equal(copiedMenuBlock.element.children[0].children[1].children[0].className, "blocks-system-copy", "a menu copy action must remain opt-in");
const menuFreeBlock = configured.add("<p>no menu</p>", {
  id: "no-menu",
  menu: false
});
assert.equal(menuFreeBlock.element.children.length, 1, "menu: false must disable an inherited automatic menu");
const configuredChildren = configuredField.children.length;
assert.throws(function () {
  configured.add("<p>invalid menu</p>", { id: "invalid-menu", menu: "yes" });
}, /add\(\).*menu/, "invalid local menu defaults must fail at the add boundary");
assert.equal(configuredField.children.length, configuredChildren, "invalid menu settings must not append a partial block");
assert.throws(function () {
  createBlocksSystem({ blockDefaults: "menu" });
}, /blockDefaults/, "blockDefaults must be an object");
assert.throws(function () {
  createBlocksSystem({ blockDefaults: { menu: "yes" } });
}, /blockDefaults\.menu/, "blockDefaults.menu must be boolean or an options object");

assert.throws(function () {
  createBlocksSystem({ layout: "dense" });
}, /layout/, "unknown layout modes must fail early");
assert.throws(function () {
  createBlocksSystem({ snap: true });
}, /layout.*fixed-grid/, "the retired snap option must fail with one exact replacement");
assert.throws(function () {
  createBlocksSystem({ placement: "flow" });
}, /layout.*flow-grid/, "the retired placement option must fail with one exact replacement");
assert.throws(function () {
  createBlocksSystem({ layout: "fixed-grid", resizable: true });
}, /resizable.*flow-grid/, "resize must reject every layout where it cannot work");
const freeLayout = createBlocksSystem({ layout: "free", variant: "regular" });
const freeLayoutField = new TestElement();
freeLayout.attach(freeLayoutField);
const freeBlock = freeLayout.add("free", { id: "free-block" });
assert.throws(function () { freeLayout.setGrid(2, 2); }, /layout/, "free layout must reject unused grid dimensions");
assert.throws(function () { freeLayout.compact(); }, /fixed-grid/, "free layout must reject unused compaction");
assert.throws(function () { freeBlock.span(2, 1); }, /layout/, "free blocks must reject unused grid spans");
assert.throws(function () { freeBlock.place(1, 1); }, /fixed-grid/, "free blocks must reject fixed addresses");

const flowing = createBlocksSystem({
  layout: "flow-grid",
  resizable: true,
  variant: "regular"
});
const flowingField = new TestElement();
flowing.attach(flowingField).setGrid(4, 6);
assert.equal(flowing.layout, "flow-grid", "flow-grid layout must be readable");
assert.equal(flowing.resizable, true, "interactive resizing must be configurable");
assert.equal(flowingField.getAttribute("data-layout"), "flow-grid", "one layout mode must be exposed to CSS");
assert.equal(flowingField.getAttribute("data-resizable"), "true", "resize state must be exposed to CSS");
const flowBravo = flowing.add("bravo", { id: "flow-bravo", title: "Bravo" }).span(2, 2);
assert.throws(function () {
  flowing.add("local resize", { id: "local-resize", resizable: false });
}, /options\.resizable/, "per-block resize must not remain as a second switch");
const flowAlpha = flowing.add("alpha", { id: "flow-alpha", title: "Alpha" }).span(1, 3);
flowAlpha.minimized = true;
assert.equal("flow" in flowBravo, false, "a flow-grid block must not expose a redundant flow switch");
assert.equal("resizable" in flowBravo, false, "resizing must not have overlapping system and block switches");
assert.equal(flowBravo.element.getAttribute("data-block-resizable"), "true", "effective resize state must be exposed to CSS");
assert.equal(flowAlpha.element.getAttribute("data-block-resizable"), "false", "a minimized titlebar must not retain overlapping resize controls");
assert.equal(flowBravo.element.style.getPropertyValue("--block-column"), "", "flow-grid blocks must remain addressless");
assert.equal(flowBravo.element.style.getPropertyValue("--block-row"), "", "flow-grid blocks must remain addressless");
assert.throws(function () { flowBravo.place(1, 1); }, /fixed-grid/, "flow-grid must reject fixed block addresses");
assert.throws(function () { flowing.compact(); }, /fixed-grid/, "flow-grid must reject fixed-grid compaction");

const savedFlowLayout = flowing.exportLayout();
assert.deepEqual(savedFlowLayout, {
  version: 1,
  layout: "flow-grid",
  grid: { columns: 4, rows: 6 },
  blocks: [
    { id: "flow-bravo", span: [2, 2], place: null, minimized: false, docked: false, pinned: false },
    { id: "flow-alpha", span: [1, 3], place: null, minimized: true, docked: false, pinned: false }
  ]
}, "layout export must preserve DOM order, spans, placement and minimized state without content");

flowingField.insertBefore(flowAlpha.element, flowBravo.element);
flowBravo.span(1, 1);
flowAlpha.minimized = false;
assert.equal(flowing.restoreLayout(savedFlowLayout), flowing, "layout restore must remain chainable");
assert.deepEqual(
  flowingField.children.filter((child) => child.matches?.(".blocks-system-object")).map((child) => child.getAttribute("data-block-object")),
  ["flow-bravo", "flow-alpha"],
  "layout restore must recover the saved DOM order"
);
assert.equal(flowBravo.element.style.getPropertyValue("--block-span-columns"), "2", "layout restore must recover column spans");
assert.equal(flowBravo.element.style.getPropertyValue("--block-span-rows"), "2", "layout restore must recover row spans");
assert.equal(flowAlpha.minimized, true, "layout restore must recover minimized state");
assert.throws(function () { flowing.restoreLayout({ version: 2, layout: "flow-grid", blocks: [] }); }, /version/, "unknown layout versions must fail early");
assert.throws(function () { flowing.restoreLayout({ version: 1, blocks: [] }); }, /layoutmodus/, "a snapshot must name its layout mode explicitly");
assert.throws(function () { flowing.restoreLayout({ version: 1, layout: "fixed-grid", blocks: [] }); }, /layout/, "a snapshot from another layout mode must fail early");

const responsiveFixed = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const responsiveFixedField = new TestElement();
responsiveFixed.attach(responsiveFixedField).setGrid(3, 8);
const responsiveLead = responsiveFixed.add("lead", { id: "responsive-lead" }).span(3, 2);
const responsiveDetail = responsiveFixed.add("detail", { id: "responsive-detail" }).span(1, 2);
responsiveDetail.minimized = true;
const wideFixedLayout = responsiveFixed.exportLayout();
assert.deepEqual(wideFixedLayout.blocks.map(({ id, place }) => ({ id, place })), [
  { id: "responsive-lead", place: null },
  { id: "responsive-detail", place: null }
], "addressless fixed-grid export must preserve DOM order without inventing positions");
responsiveFixed.restoreLayout({
  version: 1,
  layout: "fixed-grid",
  blocks: wideFixedLayout.blocks.map((block) => ({
    ...block,
    span: block.id === "responsive-lead" ? [1, 4] : [1, 2],
    place: null
  }))
});
responsiveFixed.setGrid(1, 8);
assert.deepEqual(responsiveFixed.exportLayout(), {
  version: 1,
  layout: "fixed-grid",
  grid: { columns: 1, rows: 8 },
  blocks: [
    { id: "responsive-lead", span: [1, 4], place: null, minimized: false, docked: false, pinned: false },
    { id: "responsive-detail", span: [1, 2], place: null, minimized: true, docked: false, pinned: false }
  ]
}, "fixed-grid restore must support a consumer breakpoint change while preserving order and state");
assert.equal(responsiveLead.element.style.getPropertyValue("--block-span-columns"), "1", "responsive restore must apply the compact lead span");

const compacting = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const compactingField = new TestElement();
const compactChanges = [];
compactingField.addEventListener("blocks:change", function (event) {
  compactChanges.push(event.detail);
});
compacting.attach(compactingField).setGrid(1, 6);
const compactFirst = compacting.add("first", { id: "compact-first" }).place(1, 1);
const compactSecond = compacting.add("second", { id: "compact-second" }).place(1, 3);
const compactThird = compacting.add("third", { id: "compact-third" }).span(1, 2).place(1, 5);
assert.equal(compacting.compact(), compacting, "compact must remain chainable on the system");
assert.equal(compactFirst.element.style.getPropertyValue("--block-row"), "1", "compact must keep already tight blocks in place");
assert.equal(compactSecond.element.style.getPropertyValue("--block-row"), "2", "compact must fill the first vertical gap");
assert.equal(compactThird.element.style.getPropertyValue("--block-row"), "3", "compact must preserve spans while moving upward");
assert.equal(compactingField.style.getPropertyValue("--blocks-rows"), "6", "compact must not silently shrink the configured grid");
assert.deepEqual(compactChanges.pop(), {
  type: "compact",
  id: null,
  ids: ["compact-second", "compact-third"]
}, "compact must publish the moved block ids");
compacting.compact();
assert.equal(compactChanges.filter((change) => !["add", "grid", "layout"].includes(change.type)).length, 0, "a no-op compact must not publish a change event");

const closingCollapse = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const closingCollapseField = new TestElement();
closingCollapse.attach(closingCollapseField).setGrid(1, 6);
closingCollapse.add("top", { id: "close-collapse-top" }).place(1, 1);
const closingGap = closingCollapse.add("gap", { id: "close-collapse-gap" }).place(1, 2);
const closingLower = closingCollapse.add("lower", { id: "close-collapse-lower" }).place(1, 4);
closingGap.remove();
assert.equal(
  closingLower.element.style.getPropertyValue("--block-row"),
  "4",
  "removing a fixed-grid block must preserve every remaining address"
);

const closingRowCollapse = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const closingRowCollapseField = new TestElement();
const closingRowChanges = [];
closingRowCollapseField.addEventListener("blocks:change", function (event) {
  closingRowChanges.push(event.detail);
});
closingRowCollapse.attach(closingRowCollapseField).setGrid(3, 6);
closingRowCollapse.add("top", { id: "close-row-top" }).span(3, 1).place(1, 1);
const closingPartialRow = closingRowCollapse.add("gap", { id: "close-row-gap" }).span(2, 1).place(1, 2);
const closingWideLower = closingRowCollapse.add("lower", { id: "close-row-lower" }).span(3, 1).place(1, 4);
closingPartialRow.remove();
assert.equal(
  closingWideLower.element.style.getPropertyValue("--block-row"),
  "4",
  "removing the only block on a row must still preserve later fixed addresses"
);
assert.deepEqual(closingRowChanges.find((change) => change.type === "remove").ids, ["close-row-gap"], "remove must report removal without implicit compaction");

const intentionalSpace = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const intentionalSpaceField = new TestElement();
intentionalSpace.attach(intentionalSpaceField).setGrid(1, 6);
const intentionalLower = intentionalSpace.add("lower", { id: "intentional-lower" }).place(1, 4);
assert.equal(
  intentionalLower.element.style.getPropertyValue("--block-row"),
  "4",
  "a grid cell that was never closed must remain intentional empty space"
);

compactSecond.minimized = true;
compactSecond.minimized = true;
compactSecond.minimized = false;
compactThird.remove();
assert.throws(function () { compactThird.remove(); }, /verwijderd/, "removed blocks must not publish duplicate remove events");
const compactStateChanges = compactChanges.filter((change) => !["add", "grid", "layout"].includes(change.type));
assert.deepEqual(compactStateChanges.map((change) => change.type), ["minimize", "restore", "remove"], "state changes must publish one stable change event");
assert.deepEqual(compactStateChanges.map((change) => change.id), ["compact-second", "compact-second", "compact-third"], "state change events must identify their block");

const signalling = createBlocksSystem({ layout: "fixed-grid", variant: "regular" });
const signallingField = new TestElement();
const signals = [];
signalling.attach(signallingField).setGrid(2, 1);
signallingField.addEventListener("blocks:change", function (event) { signals.push([event.detail.type, event.detail.id]); });
const signalled = signalling.add("<p>signal</p>", { id: "signal" });
signalled.span(1, 3);
signalled.span(1, 3);
signalled.place(2, 1);
signalling.setGrid(3, 1);
signalling.setGrid(3, 1);
assert.deepEqual(signals, [["add", "signal"], ["grid", null], ["layout", "signal"], ["layout", "signal"], ["grid", null]],
  "add, span, place and grid changes must publish one stable change event per real change");

const inheriting = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { copy: true, dock: false } } });
inheriting.attach(new TestElement());
const inheritingBlock = inheriting.add("<p>inherit</p>", { id: "inherit", menu: false });
const inheritingControls = () => [...inheritingBlock.element.children[0].children[1].children].map((button) => button.className);
inheritingBlock.menu("later", true);
assert.deepEqual(inheritingControls(), ["blocks-system-copy"], "menu(name, true) must apply the inherited block defaults like add()");
inheritingBlock.menu("later", { minimize: true });
assert.deepEqual(inheritingControls(), ["blocks-system-copy", "blocks-system-minimize"], "menu(name, options) must fill missing options from the block defaults");
inheritingBlock.menu("later", false);
assert.deepEqual(inheritingControls(), [], "menu(name, false) must keep the titlebar without controls");
assert.throws(function () { inheritingBlock.menu("later", "yes"); }, TypeError, "menu(name, options) must reject anything but a boolean or an object");

const glyphs = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { dock: true, close: true } } });
glyphs.attach(new TestElement());
const glyphBlock = glyphs.add("<p>glyph</p>", { id: "glyph" });
const glyphOf = (className) => [...glyphBlock.element.children[0].children[1].children].find((button) => button.className === className)?.getAttribute("data-icon");
assert.equal(glyphOf("blocks-system-dock-toggle"), "dock", "the reversible dock action keeps the familiar close glyph");
assert.equal(glyphOf("blocks-system-close"), "close", "destructive removal must not share the dock glyph");

assert.equal(createBlocksSystem().labels.pin, "pin as favorite", "consumers must be able to configure the pin label");
assert.equal(createBlocksSystem().labels.unpin, "remove as favorite", "consumers must be able to configure the unpin label");

const pinning = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { pin: true } } });
const pinningField = new TestElement();
pinning.attach(pinningField);
const pinFirst = pinning.add("<p>first</p>", { id: "pin-first" });
const pinSecond = pinning.add("<p>second</p>", { id: "pin-second" });
const pinThird = pinning.add("<p>third</p>", { id: "pin-third" });
const pinOrder = () => pinningField.children.filter((child) => child.className === "blocks-system-object").map((child) => child.getAttribute("data-block-object"));
assert.equal(pinFirst.pinned, false, "a block must start unpinned");
assert.deepEqual(pinOrder(), ["pin-first", "pin-second", "pin-third"], "unpinned blocks must keep their add() order");
pinThird.pin();
assert.equal(pinThird.pinned, true, "pin() without an argument must pin the block");
assert.deepEqual(pinOrder(), ["pin-third", "pin-first", "pin-second"], "a pinned block must move in front of the unpinned blocks");
pinFirst.pin();
assert.deepEqual(pinOrder(), ["pin-third", "pin-first", "pin-second"], "a second pin must join the front group in the order it was pinned, after the first");
pinThird.pin(false);
assert.equal(pinThird.pinned, false, "pin(false) must unpin the block");
assert.deepEqual(pinOrder(), ["pin-first", "pin-third", "pin-second"], "unpinning must drop the block to the front of the unpinned group, not restore its old position");
const pinSignals = [];
pinningField.addEventListener("blocks:change", function (event) {
  if (["pin", "unpin"].includes(event.detail?.type)) pinSignals.push([event.detail.type, event.detail.id]);
});
pinSecond.pin();
pinSecond.pin();
pinSecond.pinned = false;
assert.deepEqual(pinSignals, [["pin", "pin-second"], ["unpin", "pin-second"]], "pin and unpin must publish one stable change event per real change, via method or property");

const pinButton = () => [...pinFirst.element.children[0].children[1].children].find((button) => button.className === "blocks-system-pin");
assert.equal(pinButton().getAttribute("data-icon"), "unpin", "a pinned block must show the filled star");
assert.equal(pinButton().getAttribute("aria-pressed"), "true", "a pinned block's pin button must report pressed");
pinFirst.pin(false);
assert.equal(pinButton().getAttribute("data-icon"), "pin", "an unpinned block must show the empty star");

const pinExport = pinning.exportLayout().blocks;
assert.deepEqual(pinExport.map((entry) => [entry.id, entry.pinned]), [
  ["pin-first", false],
  ["pin-second", false],
  ["pin-third", false],
], "exportLayout must report the current pinned state for every block");
pinSecond.pin();
assert.equal(pinning.exportLayout().blocks.find((entry) => entry.id === "pin-second").pinned, true, "exportLayout must reflect a pin taken after the first export");

// Regel 1: een favoriet blijft altijd zichtbaar; regel 2: een weggezet block heeft geen ster.
const exclusive = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { pin: true, dock: true } } });
const exclusiveField = new TestElement();
exclusive.attach(exclusiveField);
const exclusiveBlock = exclusive.add("<p>x</p>", { id: "exclusive", title: "X" });
const exclusiveControl = (className) => [...exclusiveBlock.element.children[0].children[1].children].find((button) => button.className === className);
const exclusiveSignals = [];
exclusiveField.addEventListener("blocks:change", function (event) { exclusiveSignals.push(event.detail.type); });
assert.equal(exclusiveControl("blocks-system-dock-toggle").disabled, false, "an unpinned block keeps its dock button enabled");
exclusiveBlock.pin();
assert.equal(exclusiveControl("blocks-system-dock-toggle").disabled, true, "a pinned block's dock button must be disabled, not hidden");
assert.equal(exclusiveControl("blocks-system-dock-toggle").getAttribute("aria-label"), "X a favorite stays visible; remove the star first", "the disabled dock button must explain itself");
exclusiveBlock.dock();
exclusiveBlock.docked = true;
assert.equal(exclusiveBlock.docked, false, "dock() on a pinned block must do nothing");
assert.deepEqual(exclusiveSignals, ["pin"], "a refused dock must not publish a change");
exclusiveBlock.pin(false);
assert.equal(exclusiveControl("blocks-system-dock-toggle").disabled, false, "unpinning re-enables the dock button");
assert.equal(exclusiveControl("blocks-system-dock-toggle").getAttribute("aria-label"), "X close to the dock", "the dock button gets its normal label back");
exclusiveBlock.dock();
assert.equal(exclusiveBlock.docked, true);
exclusiveBlock.pin();
exclusiveBlock.pinned = true;
assert.equal(exclusiveBlock.pinned, false, "pin() on a docked block must do nothing");
assert.equal(exclusiveControl("blocks-system-pin").disabled, true, "a docked block's pin button must be disabled");
assert.deepEqual(exclusiveSignals, ["pin", "unpin", "dock"], "a refused pin must not publish a change");
exclusiveBlock.dock(false);
assert.equal(exclusiveControl("blocks-system-pin").disabled, false, "undocking re-enables the pin button");

const dockPinOrder = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { pin: true, dock: true } } });
const dockPinField = new TestElement();
dockPinOrder.attach(dockPinField);
const dpA = dockPinOrder.add("<p>a</p>", { id: "dp-a", title: "A" });
const dpB = dockPinOrder.add("<p>b</p>", { id: "dp-b", title: "B" });
const dpC = dockPinOrder.add("<p>c</p>", { id: "dp-c", title: "C" });
const dpLiveOrder = () => dockPinField.children.filter((child) => child.className === "blocks-system-object").map((child) => child.getAttribute("data-block-object"));
dpB.dock();
dpC.pin();
assert.deepEqual(
  dockPinOrder.exportLayout().blocks.map((entry) => entry.id),
  ["dp-c", "dp-a", "dp-b"],
  "pinning a later block while another is docked must shift the docked return position behind the newly pinned block"
);
dpB.dock(false);
assert.deepEqual(
  dpLiveOrder(),
  ["dp-c", "dp-a", "dp-b"],
  "undocking after a later block was pinned must return the block to its relative unpinned neighbor, not one slot earlier"
);
dpC.pin(false);
dpA.dock();
dpB.dock();
assert.deepEqual(
  dockPinOrder.exportLayout().blocks.map((entry) => entry.id),
  ["dp-c", "dp-a", "dp-b"],
  "docking multiple blocks in sequence must preserve their relative order in exportLayout"
);
dpB.dock(false);
dpA.dock(false);
assert.deepEqual(
  dpLiveOrder(),
  ["dp-c", "dp-a", "dp-b"],
  "undocking multiple blocks in reverse order must still restore their original sequence"
);

// Stap 3: rail onder het raster, samenvatting in de chip, terugzetknop ↩.
assert.equal(createBlocksSystem().dockPosition, "top", "the rail stays above the grid unless a consumer asks otherwise");
assert.equal(createBlocksSystem({ dockPosition: "bottom" }).dockPosition, "bottom");
assert.throws(function () { createBlocksSystem({ dockPosition: "left" }); }, TypeError, "dockPosition accepts only top or bottom");
const railed = createBlocksSystem({ variant: "regular", dockPosition: "bottom" });
const railedField = new TestElement();
railed.attach(railedField);
assert.equal(railedField.getAttribute("data-blocks-dock-position"), "bottom", "the field must expose the rail position for CSS");
railed.dockPosition = "top";
assert.equal(railedField.getAttribute("data-blocks-dock-position"), "top", "the position is a live property");
assert.throws(function () { railed.dockPosition = "middle"; }, TypeError);
const summarized = railed.add("<p>full text</p>", { id: "summarized", title: "S", summary: "<em>short</em>" });
const summaryNode = () => [...summarized.element.children].find((child) => child.className === "blocks-system-summary");
assert.equal(summaryNode()?.innerHTML, "<em>short</em>", "add(content, { summary }) stores the summary in its own element");
assert.equal(summarized.element.getAttribute("data-block-summary"), "true");
summarized.summary("<b>other</b>");
assert.equal(summaryNode()?.innerHTML, "<b>other</b>", "block.summary(content) replaces the summary");
summarized.summary(null);
assert.equal(summaryNode(), undefined, "block.summary(null) removes it");
assert.equal(summarized.element.getAttribute("data-block-summary"), "false");
assert.throws(function () { summarized.summary(42); }, TypeError, "a summary is HTML, a Node, a factory or null");
const plain = railed.add("<p>plain</p>", { id: "plain", title: "P" });
assert.equal(plain.element.getAttribute("data-block-summary"), "false", "a block without summary says so");
const returnGlyph = () => [...plain.element.children[0].children[1].children].find((button) => button.className === "blocks-system-dock-toggle")?.getAttribute("data-icon");
assert.equal(returnGlyph(), "dock");
plain.dock();
assert.equal(returnGlyph(), "undock", "a docked block offers a return arrow, not a plus");
plain.dock(false);

// Stap 4: reset() zet alles terug naar de toestand van add().
const resetting = createBlocksSystem({ layout: "fixed-grid", variant: "regular", blockDefaults: { menu: { pin: true, dock: true, minimize: true } } });
const resettingField = new TestElement();
resetting.attach(resettingField).setGrid(3, 3);
const resetA = resetting.add("<p>a</p>", { id: "reset-a", title: "A", span: [2, 1], place: [1, 1] });
const resetB = resetting.add("<p>b</p>", { id: "reset-b", title: "B", span: [1, 2], place: [3, 1], minimized: true });
const resetC = resetting.add("<p>c</p>", { id: "reset-c", title: "C" });
const resetOrder = () => resetting.exportLayout().blocks.map((entry) => entry.id);
resetA.span(1, 1);
resetA.minimized = true;
resetB.minimized = false;
resetB.dock();
resetC.pin();
resetC.place(2, 3);
assert.deepEqual(resetOrder(), ["reset-c", "reset-a", "reset-b"], "the scenario really changed order and state");
const resetSignals = [];
resettingField.addEventListener("blocks:change", function (event) { if (event.detail.type === "reset") resetSignals.push(event.detail.ids); });
assert.equal(resetting.reset(), resetting, "reset() returns the system");
assert.deepEqual(resetting.exportLayout().blocks, [
  { id: "reset-a", span: [2, 1], place: [1, 1], minimized: false, docked: false, pinned: false },
  { id: "reset-b", span: [1, 2], place: [3, 1], minimized: true, docked: false, pinned: false },
  { id: "reset-c", span: [1, 1], place: null, minimized: false, docked: false, pinned: false }
], "reset() restores add() order, spans, places and the initial minimized state, and clears dock and pin");
assert.deepEqual(resetSignals, [["reset-a", "reset-b", "reset-c"]], "reset() publishes one reset change naming every block");
const resetD = resetting.add("<p>d</p>", { id: "reset-d", title: "D" });
resetD.pin();
resetting.reset();
assert.deepEqual(resetOrder(), ["reset-a", "reset-b", "reset-c", "reset-d"], "a block added later keeps its add() position after reset()");
resetB.remove();
resetting.reset();
assert.deepEqual(resetOrder(), ["reset-a", "reset-c", "reset-d"], "reset() forgets removed blocks");
// Het weghalen van een element kan synchroon een event geven (blur op een
// knop met focus) terwijl het block nog in het veld staat.
const detachResetD = resetD.element.remove.bind(resetD.element);
let orderDuringRemoval = null;
resetD.element.remove = function () {
  orderDuringRemoval = resetting.exportLayout().blocks.map(function (entry) { return entry.id; });
  detachResetD();
};
resetD.remove();
assert.deepEqual(orderDuringRemoval, ["reset-a", "reset-c", "reset-d"], "exportLayout() must stay consistent when a listener runs while a block leaves the field");
assert.deepEqual(resetOrder(), ["reset-a", "reset-c"], "remove() finishes after a listener read the layout");
assert.equal(typeof createBlocksSystem().reset, "function");

// Stap 4b: saveBaseline() legt de huidige indeling vast als doel van reset(),
// zodat een consument die spans en volgorde pas na add() bepaalt toch naar
// zijn eigen "oorspronkelijke" layout kan terugkeren.
const baselining = createBlocksSystem({ layout: "fixed-grid", variant: "regular", blockDefaults: { menu: { pin: true, dock: true } } });
baselining.attach(new TestElement()).setGrid(3, 3);
const baseA = baselining.add("<p>a</p>", { id: "base-a", title: "A" });
const baseB = baselining.add("<p>b</p>", { id: "base-b", title: "B" });
const baseC = baselining.add("<p>c</p>", { id: "base-c", title: "C" });
baseA.span(2, 1);
baseC.span(1, 2);
baselining.restoreLayout({
  version: 1,
  layout: "fixed-grid",
  blocks: [
    { id: "base-b", span: [1, 1], place: null, minimized: false, docked: false, pinned: false },
    { id: "base-a", span: [2, 1], place: null, minimized: false, docked: false, pinned: false },
    { id: "base-c", span: [1, 2], place: null, minimized: false, docked: false, pinned: false }
  ]
});
assert.equal(baselining.saveBaseline(), baselining, "saveBaseline() returns the system");
baseC.pin();
baseB.dock();
baseA.span(1, 1);
baselining.reset();
assert.deepEqual(baselining.exportLayout().blocks, [
  { id: "base-b", span: [1, 1], place: null, minimized: false, docked: false, pinned: false },
  { id: "base-a", span: [2, 1], place: null, minimized: false, docked: false, pinned: false },
  { id: "base-c", span: [1, 2], place: null, minimized: false, docked: false, pinned: false }
], "reset() returns to the saved baseline, not to the add() state");
const baseD = baselining.add("<p>d</p>", { id: "base-d", title: "D" });
baseD.pin();
baselining.reset();
assert.deepEqual(baselining.exportLayout().blocks.map((entry) => entry.id), ["base-b", "base-a", "base-c", "base-d"], "a block added after saveBaseline() joins the baseline at the end");

const pinRestoreTarget = createBlocksSystem({ variant: "regular", blockDefaults: { menu: { pin: true } } });
pinRestoreTarget.attach(new TestElement());
const restoreA = pinRestoreTarget.add("<p>a</p>", { id: "restore-a" });
const restoreB = pinRestoreTarget.add("<p>b</p>", { id: "restore-b" });
restoreA.pin(); // een live pin mag de opgeslagen volgorde niet overstemmen
pinRestoreTarget.restoreLayout({
  version: 1,
  layout: "free",
  blocks: [
    { id: "restore-b", span: [1, 1], place: null, minimized: false, docked: false, pinned: true },
    { id: "restore-a", span: [1, 1], place: null, minimized: false, docked: false, pinned: false },
  ],
});
assert.equal(restoreB.pinned, true, "restoreLayout must apply a saved pinned state");
assert.equal(restoreA.pinned, false, "restoreLayout must clear a live pin the snapshot does not have");
assert.deepEqual(pinRestoreTarget.exportLayout().blocks.map((entry) => entry.id), ["restore-b", "restore-a"], "restoreLayout must keep the saved pinned block in front");

assert.deepEqual(createBlocksSystem({ colorArray: [] }).colorArray, [], "an empty user color array must be valid while color variation is disabled");
assert.deepEqual(
  createBlocksSystem({ colorArray: [" #00ffff ", "var(--accent-color)", "#00ffff"] }).colorArray,
  ["#00ffff", "var(--accent-color)"],
  "colorArray must preserve and deduplicate user-supplied CSS colors"
);
assert.throws(function () {
  createBlocksSystem({ colorArray: [""] });
}, /colorArray/, "colorArray must reject empty color values");
assert.throws(function () {
  createBlocksSystem({ colorArray: [123] });
}, /colorArray/, "colorArray must require CSS colors as strings");
assert.throws(function () {
  createBlocksSystem({ colorVariation: 0.2 });
}, /colorArray/, "color variation must require user-supplied colors");
assert.throws(function () {
  createBlocksSystem({ colorVariation: 1.01 });
}, /colorVariation/, "colorVariation must stay inside the normalized probability range");
assert.throws(function () {
  createBlocksSystem({ inversionVariation: -0.01 });
}, /inversionVariation/, "inversionVariation must stay inside the normalized probability range");
assert.throws(function () {
  createBlocksSystem({ colorVary: 0.2 });
}, /colorVary heet nu colorVariation/, "the retired colorVary option must fail with its replacement name");
const minConfigured = createMinBlocksSystem({
  layout: "fixed-grid",
  draggable: false,
  variant: "regular",
  colorArray: ["yellow", "blue", "yellow"],
  colorVariation: 0.2,
  inversionVariation: 0.5,
  blockDefaults: { menu: { close: true, minimize: true } }
});
const minConfiguredField = new TestElement();
minConfigured.attach(minConfiguredField);
const minDefaultMenuBlock = minConfigured.add("<p>min default menu</p>", {
  id: "min-default-menu",
  title: "min default menu"
});
defaultMenuBlock.color = "cyan";
minDefaultMenuBlock.color = "cyan";
assert.equal(minConfigured.layout, configured.layout, "source and minified creation-time layout must match");
assert.equal(minConfigured.draggable, configured.draggable, "source and minified creation-time dragging must match");
assert.deepEqual(minConfigured.colorArray, configured.colorArray, "source and minified creation-time color arrays must match");
assert.equal(minConfigured.colorVariation, configured.colorVariation, "source and minified creation-time color variation must match");
assert.equal(minConfigured.inversionVariation, configured.inversionVariation, "source and minified creation-time inversion variation must match");
assert.equal(minDefaultMenuBlock.element.children[0].children[1].children.length, 3, "source and minified block menu defaults must match");
assert.equal(minDefaultMenuBlock.element.style.getPropertyValue("--block-color"), defaultMenuBlock.element.style.getPropertyValue("--block-color"), "source and minified direct block colors must match");
assert.equal(minDefaultMenuBlock.element.style.getPropertyValue("--block-menu-color"), "var(--blocks-ink-color)", "direct block colors must keep a readable neutral menu fallback outside a rendered browser");

const colorSamples = [0, 0.199999, 0.2, 0.999999];
const colorful = createBlocksSystem({
  variant: "random",
  colorArray: ["yellow", "blue"],
  colorVariation: 0.2,
  inversionVariation: 1 / 3,
  random: () => colorSamples.shift()
});
const colorfulField = new TestElement();
colorful.attach(colorfulField);
const yellowRandom = colorful.add("<p>yellow</p>", { id: "yellow-random" });
const blueRandom = colorful.add("<p>blue</p>", { id: "blue-random" });
const regularRandom = colorful.add("<p>regular</p>", { id: "regular-random" });
const inverseRandom = colorful.add("<p>inverse</p>", { id: "inverse-random" });
const explicitColor = colorful.add("<p>explicit</p>", { id: "explicit-color", variant: "magenta" });
assert.deepEqual(
  [yellowRandom.variant, blueRandom.variant, regularRandom.variant, inverseRandom.variant, explicitColor.variant],
  ["color", "color", "regular", "inverse", "magenta"],
  "colorVariation and inversionVariation must divide one stable random range without affecting explicit variants"
);
assert.equal(yellowRandom.element.getAttribute("data-block-color"), "yellow", "a selected user color must be exposed independently from the generic color variant");
assert.equal(yellowRandom.element.style.getPropertyValue("--block-array-color"), "yellow", "a selected user color must feed the generic CSS hook");
assert.equal(blueRandom.element.getAttribute("data-block-color"), "blue", "each colored block must retain its selected user value");
assert.equal(regularRandom.element.getAttribute("data-block-color"), null, "monochrome blocks must not expose a user color");
assert.equal(explicitColor.element.getAttribute("data-block-color"), null, "custom explicit variants must remain consumer CSS hooks, not library colors");
colorful.colorArray = ["cyan", "cyan"];
colorful.colorVariation = 1;
assert.deepEqual(colorful.colorArray, ["cyan"], "runtime color arrays must stay normalized and deduplicated as CSS colors");
assert.equal(colorful.colorVariation, 1, "runtime color variation must remain writable for future blocks");
assert.equal(yellowRandom.element.getAttribute("data-block-color"), "yellow", "changing system color settings must not recolor existing blocks");
const cyanRandom = colorful.add("<p>cyan</p>", { id: "cyan-random" });
assert.equal(cyanRandom.variant, "color", "runtime color settings must use the generic library color variant");
assert.equal(cyanRandom.element.getAttribute("data-block-color"), "cyan", "runtime color settings must apply the user's value to future random blocks");
cyanRandom.variant = "inverse";
assert.equal(cyanRandom.element.getAttribute("data-block-color"), null, "switching to a monochrome variant must clear the selected user color");
assert.equal(cyanRandom.element.style.getPropertyValue("--block-array-color"), "", "switching variants must clear the generic color CSS hook");
assert.throws(function () { colorful.colorArray = []; }, /colorArray/, "an active color variation must not lose its user color source");
colorful.colorVariation = 0;
colorful.colorArray = [];
assert.deepEqual(colorful.colorArray, [], "the user must be able to clear the palette after disabling color variation");
assert.throws(function () { colorful.colorVariation = 0.2; }, /colorArray/, "runtime color variation must require a non-empty user array");
colorful.inversionVariation = 1;
assert.equal(colorful.add("<p>inverse</p>", { id: "future-inverse" }).variant, "inverse", "runtime inversion variation must apply to future monochrome blocks");
assert.throws(function () { colorful.colorVariation = "0.2"; }, /colorVariation/, "runtime color variation must require a number");
assert.throws(function () { colorful.inversionVariation = "0.2"; }, /inversionVariation/, "runtime inversion variation must require a number");

const inversionSamples = [0, 0.799999, 0.8, 0.999999];
const monochrome = createBlocksSystem({
  variant: "random",
  colorVariation: 0,
  inversionVariation: 0.2,
  random: () => inversionSamples.shift()
});
const monochromeField = new TestElement();
monochrome.attach(monochromeField);
assert.deepEqual(
  ["a", "b", "c", "d"].map((id) => monochrome.add("<p>mono</p>", { id }).variant),
  ["regular", "regular", "inverse", "inverse"],
  "inversionVariation must reserve the upper share of the non-color range for inverse blocks"
);

const adapterHost = new TestElement();
const mountedNode = await local.mount("plain-html", adapterHost, { value: "ready" });
assert.equal(mountedNode.getAttribute("data-value"), "ready", "mount must pass overrides to the registered adapter");
assert.equal(adapterHost.getAttribute("data-block-mounted"), "plain-html", "mount must expose the active definition on its host");
assert.equal(local.unmount(adapterHost), true, "unmount must report a mounted adapter");
assert.equal(adapterUnmounts, 1, "unmount must run the registered adapter cleanup");
assert.equal(adapterHost.children.length, 0, "unmount must remove the mounted adapter root");
assert.equal(adapterHost.getAttribute("data-block-mounted"), null, "unmount must clear the host state");

local.registerAdapter("nested-root", {
  mount({ host }) {
    const wrapper = document.createElement("article");
    const nested = document.createElement("span");
    wrapper.appendChild(nested);
    host.appendChild(wrapper);
    return nested;
  }
});
local.register({ id: "nested-root", adapter: "nested-root" });
const nestedRootHost = new TestElement();
await assert.rejects(
  local.mount("nested-root", nestedRootHost),
  /root-element/,
  "mount must reject a descendant that is not the direct adapter root"
);
assert.equal(nestedRootHost.getAttribute("data-block-mounted"), null, "a rejected adapter root must not mark the host as mounted");

const field = new TestElement();
const font = {
  href: "https://fonts.example.test/css2?family=Oswald:wght@400;600&display=swap",
  family: "Oswald"
};
local.font = font;
local.font = font;
assert.deepEqual(local.font, font, "font configuration must remain readable");
assert.equal(document.head.children.length, 1, "the same font stylesheet must load only once");
assert.equal(document.head.children[0].getAttribute("data-blocks-system-font"), "", "injected font links must be identifiable");
assert.throws(function () { local.font = { family: "" }; }, /family mag niet leeg/, "empty font families must fail early");
local.attach(field);
assert.equal(field.style.getPropertyValue("--blocks-font-family"), '"Oswald"', "the configured font must reach the attached field");
const nextField = new TestElement();
local.attach(nextField);
assert.equal(field.style.getPropertyValue("--blocks-font-family"), "", "reattaching must clear the library font token from the old field");
assert.equal(nextField.style.getPropertyValue("--blocks-font-family"), '"Oswald"', "reattaching must apply the configured font to the new field");
local.font = null;
assert.equal(nextField.style.getPropertyValue("--blocks-font-family"), "", "resetting font must restore the CSS default");
local.setGrid(4, 4);
assert.equal(local.columns, 4, "setGrid must expose the current column count");
assert.equal(local.rows, 4, "setGrid must expose the current row count");
assert.throws(function () { local.columns = 9; }, TypeError, "grid columns must remain read-only");
assert.throws(function () { local.rows = 9; }, TypeError, "grid rows must remain read-only");
const object = local.add("<p>span</p>", { id: "span-test" });
assert.equal(object.element.children[0].children[1].children.length, 1, "blocks must gain only the reversible dock control by default");
assert.equal(object.draggable, true, "blocks must be individually draggable by default");
assert.equal(object.element.getAttribute("data-block-draggable"), "true", "the effective per-block drag state must be exposed to CSS");
assert.equal(object.minimized, false, "blocks must start restored unless configured otherwise");
assert.equal(object.variant, "inverse", "an unspecified block must receive a stable random monochrome variant");
assert.equal(object.element.getAttribute("data-block-variant"), "inverse", "the resolved variant must be exposed to CSS");
object.variant = "default";
assert.equal(object.variant, "regular", "the default alias must resolve to regular");
object.variant = "random";
assert.equal(object.variant, "inverse", "an explicit random assignment must reroll the block");
assert.throws(function () { object.variant = "not valid"; }, /Ongeldige blockvariant/, "invalid variant names must fail early");
assert.equal(typeof object.span, "function", "every block must expose span(x, y)");
assert.equal(typeof object.fitHeight, "function", "every grid block must expose fitHeight()");
assert.equal(object.span(2, 1), object, "span must remain chainable");
assert.equal(object.element.style.getPropertyValue("--block-span-columns"), "2", "span x must set whole column units");
assert.equal(object.element.style.getPropertyValue("--block-span-rows"), "1", "span y must set whole row units");
assert.equal(object.place(2, 2), object, "place must remain chainable");
assert.equal(object.element.style.getPropertyValue("--block-column"), "2", "place x must set a one-based column");
assert.equal(object.element.style.getPropertyValue("--block-row"), "2", "place y must set a one-based row");
assert.equal("flow" in object, false, "fixed-grid blocks must not expose a second placement mode");
object.menu("span");
assert.equal(object.element.children[0].children[1].children.length, 1, "menu() must use the same dock-only default as add()");
assert.equal(object.element.children[0].children[0].tabIndex, 0, "a draggable title handle must be keyboard-focusable");
assert.equal(object.element.children[0].children[0].getAttribute("role"), "button", "a draggable title handle must expose its interaction role");
assert.match(object.element.children[0].children[0].getAttribute("aria-label"), /arrow keys/, "a draggable title handle must explain its keyboard control in the configured language");
assert.equal(object.element.children[0].children[0].getAttribute("aria-keyshortcuts"), "ArrowLeft ArrowUp ArrowRight ArrowDown", "a draggable title handle must publish its supported keys");
assert.equal(object.element.children[0].getAttribute("role"), null, "the menu header must not wrap action buttons in an interactive role");
assert.match(object.element.children[0].children[1].children[0].getAttribute("aria-label"), /to the dock/, "the dock control must explain its reversible destination");
local.draggable = false;
assert.equal(object.element.children[0].children[0].tabIndex, -1, "a locked title handle must leave the keyboard tab order");
assert.equal(object.element.children[0].children[0].getAttribute("role"), null, "a locked title must not promise a button interaction");
assert.equal(object.element.children[0].children[0].getAttribute("aria-label"), null, "a locked title must not promise arrow-key movement");
assert.equal(object.element.children[0].children[0].getAttribute("aria-keyshortcuts"), null, "a locked title must not publish inactive shortcuts");
local.draggable = true;
assert.equal(object.element.children[0].children[0].tabIndex, 0, "unlocking must restore the keyboard handle");
object.draggable = false;
assert.equal(object.draggable, false, "one block must be independently lockable");
assert.equal(object.element.getAttribute("data-block-draggable"), "false", "a locked block must expose its inactive drag state");
assert.equal(object.element.children[0].children[0].tabIndex, -1, "an individually locked block must leave the keyboard tab order");
assert.equal(object.element.children[0].children[0].getAttribute("role"), null, "an individually locked title must not promise movement");
object.draggable = true;
assert.equal(object.element.children[0].children[0].tabIndex, 0, "unlocking one block must restore its keyboard handle");
const handleless = local.add("<p>no handle</p>", { id: "no-handle", menu: false });
assert.equal(handleless.element.getAttribute("data-block-draggable"), "false", "without a titlebar there is no drag handle, so the block must not announce itself draggable");
handleless.menu("late handle");
assert.equal(handleless.element.getAttribute("data-block-draggable"), "true", "adding a titlebar later must restore the drag handle");
handleless.remove();
object.minimized = true;
assert.equal(object.element.getAttribute("data-block-minimized"), "true", "minimize state must be exposed to CSS");
assert.equal(object.content.getAttribute("aria-hidden"), "true", "minimized content must leave the accessibility tree");
assert.equal(object.element.style.getPropertyValue("--block-span-columns"), "2", "minimizing must preserve the configured span");
object.minimized = false;
assert.equal(object.element.getAttribute("data-block-minimized"), "false", "restoring must expose the normal state");
assert.equal(object.content.getAttribute("aria-hidden"), "false", "restoring must reveal content accessibly");
object.docked = true;
assert.equal(object.docked, true, "a block must expose its docked state");
assert.equal(object.element.getAttribute("data-block-docked"), "true", "docked state must be exposed to CSS");
assert.equal(object.content.getAttribute("aria-hidden"), "true", "docked content must leave the accessibility tree");
assert.notEqual(object.element.parentElement, local.field, "a docked block must leave the grid surface's direct object children");
assert.equal(local.exportLayout().blocks.find((entry) => entry.id === object.id).docked, true, "content-free layout export must retain dock state");
object.dock(false);
assert.equal(object.docked, false, "dock(false) must restore a block reversibly");
assert.equal(object.element.parentElement, local.field, "restoring must return the block to the grid surface");
object.dock();
assert.equal(object.docked, true, "dock() without an argument must dock, as the types and reference promise");
assert.ok(
  [...object.element.children[0].children[1].children].some((button) => String(button.getAttribute("aria-label")).endsWith(local.labels.undock)),
  "a docked block must announce its own return-from-dock label instead of the minimize restore label"
);
object.dock(false);
assert.throws(function () { object.span(0, 1); }, /positieve gehele/, "invalid spans must fail early");
assert.throws(function () { object.span(5, 1); }, /past niet/, "a block cannot span beyond its grid");
assert.throws(function () { object.place(0, 1); }, /positieve gehele/, "invalid positions must fail early");
assert.throws(function () { object.place(4, 2); }, /past niet/, "a placed span cannot exceed the grid edge");
local.variant = "blue";
const neighbour = local.add("<p>neighbour</p>", { id: "place-test" });
assert.equal(neighbour.variant, "blue", "an explicit system variant must apply to new blocks");
assert.throws(function () { local.variant = "not valid"; }, /Ongeldige blockvariant/, "invalid system variants must fail early");
assert.throws(function () { neighbour.place(2, 2); }, /overlapt/, "explicitly placed blocks cannot overlap");
neighbour.place(1, 1);
assert.throws(function () { local.setGrid(2, 4); }, /past niet/, "a grid cannot shrink below an existing placed span");
object.remove();
assert.doesNotThrow(function () { local.setGrid(1, 1); }, "removed blocks must release their span constraint");
assert.equal(local.columns, 1, "shrinking the grid must update readable columns");
assert.equal(local.rows, 1, "shrinking the grid must update readable rows");
assert.throws(function () { object.remove(); }, /verwijderd/, "removed blocks cannot publish duplicate remove events");
assert.throws(function () { object.menu("removed", true); }, /verwijderd/, "removed blocks cannot recreate menus");
assert.throws(function () { object.span(1, 1); }, /verwijderd/, "removed blocks cannot re-enter span state");
assert.throws(function () { object.fitHeight(); }, /verwijderd/, "removed blocks cannot measure stale content");
assert.throws(function () { object.place(1, 1); }, /verwijderd/, "removed blocks cannot re-enter position state");
assert.throws(function () { object.minimized = false; }, /verwijderd/, "removed blocks cannot change minimized state");

const dutch = createBlocksSystem({
  labels: {
    move: "bewegen",
    restore: "openen",
    minimize: "inklappen",
    dock: "links bewaren",
    close: "verwijderen",
    copy: "inhoud meenemen",
    copied: "inhoud klaar",
    copyFailed: "kopiëren mislukt"
  }
});
assert.equal(dutch.labels.close, "verwijderen", "consumers must be able to configure accessible labels");
assert.equal(dutch.labels.dock, "links bewaren", "consumers must be able to configure the dock label");
assert.equal(createBlocksSystem().labels.undock, "return from the dock", "undocking must have its own label; restore belongs to minimize");
assert.equal(createBlocksSystem().labels.restore, "restore", "restore keeps its minimize meaning");
assert.equal(dutch.labels.copy, "inhoud meenemen", "consumers must be able to configure copy feedback labels");
const documentLanguage = document.documentElement.lang;
document.documentElement.lang = "nl";
const dutchDefaults = createBlocksSystem().labels;
document.documentElement.lang = documentLanguage;
assert.equal(dutchDefaults.dock, "naar de dock sluiten", "the Dutch dock label must name the dock, not a side");
assert.equal(dutchDefaults.undock, "terug uit de dock", "the Dutch undock label must mirror the dock label");
assert.deepEqual(Object.keys(dutchDefaults), Object.keys(singleton.labels), "Dutch and English defaults must cover the same labels");
assert.throws(function () { createBlocksSystem({ labels: { close: "" } }); }, /labels\.close mag niet leeg/, "empty accessible labels must fail early");
assert.ok(
  ["hydrate", "resolveAddress", "bindSearch"].every((name) => typeof singleton[name] === "function"),
  "the system must expose hydrate, resolveAddress and bindSearch"
);

const rankedCatalog = createBlocksSystem();
rankedCatalog.register({
  id: "studierichting-beeldend",
  adapter: "html",
  label: "Vrije Beeldende Kunsten",
  category: "Onderwijs",
  description: "Atelier met nadruk op waarneming en élève-begeleiding."
});
rankedCatalog.register({
  id: "praktisch-algemeen",
  adapter: "html",
  label: "Algemene info",
  category: "Onderwijs",
  description: "Informatie voor elke vrije beeldende kunsten leerling."
});
const rankedMatches = rankedCatalog.list({ query: "vrije beeldende" });
assert.equal(rankedMatches.length, 2, "multi-word query must match across label and description");
assert.equal(rankedMatches[0].id, "studierichting-beeldend", "exact label match must rank ahead of description match");
assert.equal(rankedCatalog.list({ query: "eleve" })[0]?.id, "studierichting-beeldend", "list({ query }) must fold diacritics");

console.log("blocks.system contract — ok");
