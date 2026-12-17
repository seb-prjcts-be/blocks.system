/**
 * Generieke kern voor individueel adresseerbare blokken.
 *
 * De kern kent geen rendertechnologie. Een adapter bepaalt zelf hoe een blok
 * wordt gemount, opgeruimd en als snippet geëxporteerd.
 */

/** Versie van deze bron; gelijk aan package.json. */
export const version = "0.7.0";

const BUILT_IN_VARIANTS = Object.freeze(["regular", "inverse"]);
const BUILT_IN_LAYOUTS = Object.freeze(["free", "fixed-grid", "flow-grid"]);
const EMPTY_COLOR_ARRAY = Object.freeze([]);
const DEFAULT_INVERSION_VARIATION = 1 / 3;
const LAYOUT_VERSION = 1;
const GRID_TOO_SMALL = "BLOCKS_GRID_TOO_SMALL";
const DRAG_SETTLE_DURATION = 160;
const DRAG_SETTLE_EASING = "cubic-bezier(.2,.8,.2,1)";
const DEFAULT_MENU_OPTIONS = Object.freeze({ dock: true, close: false, minimize: false, copy: false, pin: false });
const EMPTY_MENU_OPTIONS = Object.freeze({ dock: false, close: false, minimize: false, copy: false, pin: false });
const ADD_OPTION_NAMES = Object.freeze(["id", "title", "menu", "variant", "minimized", "draggable", "span", "place", "summary"]);
// Menu-iconen op één raster van 12: lijnen in de menukleur, zodat elke knop
// even groot en even zwaar oogt, los van het lettertype.
const MENU_ICON_PATHS = Object.freeze({
    copy: "M4.5 4.5h5.5v5.5H4.5ZM7.5 2H2v5.5",
    copied: "M2.5 6.5 5 9l4.5-5.5",
    failed: "M6 2v5M6 9v1",
    minimize: "M3 7.5 6 4.5l3 3",
    restore: "M3 4.5 6 7.5l3-3",
    pin: "M6 1.5l1.3 2.9 3.2.3-2.4 2.1.7 3.1L6 8.3 3.2 9.9l.7-3.1L1.5 4.7l3.2-.3Z",
    unpin: "M6 1.5l1.3 2.9 3.2.3-2.4 2.1.7 3.1L6 8.3 3.2 9.9l.7-3.1L1.5 4.7l3.2-.3Z",
    // × sluit omkeerbaar naar de dock; alleen het definitieve verwijderen
    // draagt de cirkel.
    dock: "M3 3l6 6M9 3 3 9",
    undock: "M4.5 2 2 4.5 4.5 7M2 4.5h5a3 3 0 0 1 0 6H5",
    close: "M6 1.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9ZM4.25 4.25l3.5 3.5M7.75 4.25l-3.5 3.5"
});

// data-icon draagt de toestand voor CSS en tests; title toont de actie bij hover.
function setMenuIcon(button, name, label) {
    button.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="${MENU_ICON_PATHS[name]}"/></svg>`;
    button.setAttribute("data-icon", name);
    button.setAttribute("title", label);
}
const UI_LABELS = Object.freeze({
    en: Object.freeze({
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
    }),
    nl: Object.freeze({
        move: "verplaatsen met de pijltjestoetsen",
        moved: "{title}: plaats {position} van {total}",
        resize: "formaat wijzigen",
        restore: "herstellen",
        minimize: "minimaliseren",
        dock: "naar de dock sluiten",
        dockRail: "dock",
        undock: "terug uit de dock",
        pin: "als favoriet vastzetten",
        unpin: "favoriet ongedaan maken",
        pinnedStaysVisible: "een favoriet blijft zichtbaar; haal eerst de ster weg",
        close: "sluiten",
        copy: "inhoud kopiëren",
        copied: "inhoud gekopieerd",
        copyFailed: "kopiëren mislukt",
        reset: "indeling terugzetten",
        resetTitle: "zet de volgorde, de favorieten en de weggezette blocks terug",
        searchCount: "{total} blocks",
        searchHits: "{hits} van {total} blocks, beste treffer bovenaan",
        searchNone: "geen block gevonden voor “{query}”"
    })
});

// Vult {naam}-plaatshouders in een label; onbekende namen blijven staan.
function formatLabel(template, values) {
    return template.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(values, name) ? String(values[name]) : match));
}

function normalizeAutomaticMenu(value, inherited = null, path = "blocks.system.blockDefaults.menu") {
    if (value === undefined) return inherited;
    if (value === false) return null;
    const fallback = inherited || DEFAULT_MENU_OPTIONS;
    if (value === true) return fallback;
    if (!value || typeof value !== "object") {
        throw coded(new TypeError(`${path} verwacht true, false of een object met dock, close, minimize en copy.`), "BLOCKS_INVALID_ARGUMENT");
    }
    return Object.freeze({
        dock: value.dock === undefined ? fallback.dock : Boolean(value.dock),
        close: value.close === undefined ? fallback.close : Boolean(value.close),
        minimize: value.minimize === undefined ? fallback.minimize : Boolean(value.minimize),
        copy: value.copy === undefined ? fallback.copy : Boolean(value.copy),
        pin: value.pin === undefined ? fallback.pin : Boolean(value.pin)
    });
}

function normalizeBlockDefaults(value) {
    if (value === undefined) return Object.freeze({ menu: DEFAULT_MENU_OPTIONS });
    if (!value || typeof value !== "object") {
        throw coded(new TypeError("blocks.system.blockDefaults verwacht een object."), "BLOCKS_INVALID_ARGUMENT");
    }
    return Object.freeze({
        menu: normalizeAutomaticMenu(value.menu, DEFAULT_MENU_OPTIONS)
    });
}

function normalizeLabels(value) {
    if (value !== undefined && (!value || typeof value !== "object")) {
        throw coded(new TypeError("blocks.system.labels verwacht een object met toegankelijke UI-labels."), "BLOCKS_INVALID_ARGUMENT");
    }
    const documentLanguage = typeof document === "undefined"
        ? ""
        : String(document.documentElement?.lang || "").trim().toLowerCase();
    const defaults = documentLanguage === "nl" || documentLanguage.startsWith("nl-")
        ? UI_LABELS.nl
        : UI_LABELS.en;
    const labels = {};
    for (const name of Object.keys(defaults)) {
        const label = String(value?.[name] ?? defaults[name]).trim();
        if (!label) throw coded(new TypeError(`blocks.system.labels.${name} mag niet leeg zijn.`), "BLOCKS_INVALID_ARGUMENT");
        labels[name] = label;
    }
    return Object.freeze(labels);
}

function normalizeBlock(definition) {
    if (!definition || typeof definition !== "object") {
        throw coded(new TypeError("Een blokdefinitie moet een object zijn."), "BLOCKS_INVALID_ARGUMENT");
    }
    const id = String(definition.id || "");
    const adapter = String(definition.adapter || "");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
        throw coded(new TypeError(`Ongeldig blok-id: ${id || "(leeg)"}`), "BLOCKS_INVALID_ID");
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(adapter)) {
        throw coded(new TypeError(`Ongeldig adapter-id voor ${id}: ${adapter || "(leeg)"}`), "BLOCKS_INVALID_ID");
    }
    return Object.freeze({
        ...definition,
        id,
        adapter,
        defaults: Object.freeze({ ...(definition.defaults || {}) }),
        attributes: Object.freeze([...(definition.attributes || [])]),
        requires: Object.freeze([...(definition.requires || [])])
    });
}

function resolveHost(target) {
    const host = typeof target === "string" ? document.querySelector(target) : target;
    if (!(host instanceof Element)) throw coded(new TypeError("blocks.system verwacht een geldig host-element."), "BLOCKS_INVALID_ARGUMENT");
    return host;
}

function normalizeVariant(value) {
    const requested = String(value ?? "regular").trim().toLowerCase();
    const name = requested === "default"
        ? "regular"
        : requested === "invert" ? "inverse" : requested;
    if (name === "random") return name;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
        throw coded(new TypeError(`Ongeldige blockvariant: ${name || "(leeg)"}`), "BLOCKS_INVALID_ARGUMENT");
    }
    return name;
}

function normalizeLayout(value) {
    const layout = String(value ?? "free").trim().toLowerCase();
    if (BUILT_IN_LAYOUTS.includes(layout)) return layout;
    throw coded(new TypeError("blocks.system.layout verwacht free, fixed-grid of flow-grid."), "BLOCKS_INVALID_ARGUMENT");
}

function rejectRetiredLayoutOptions(options) {
    if (Object.hasOwn(options, "snap")) {
        throw coded(new TypeError("blocks.system.snap is vervangen door layout: free of fixed-grid."), "BLOCKS_RETIRED_OPTION");
    }
    if (Object.hasOwn(options, "placement")) {
        const replacement = String(options.placement).trim().toLowerCase() === "flow" ? "flow-grid" : "fixed-grid";
        throw coded(new TypeError(`blocks.system.placement is vervangen door layout: ${replacement}.`), "BLOCKS_RETIRED_OPTION");
    }
}

function normalizeUnitPair(value, path) {
    if (!Array.isArray(value) || value.length !== 2) {
        throw coded(new TypeError(`${path} verwacht [x, y] in hele rastereenheden.`), "BLOCKS_INVALID_ARGUMENT");
    }
    return value;
}

function normalizeRowHeight(value) {
    if (value === undefined || value === null) return null;
    const pixels = Number(value);
    if (!Number.isFinite(pixels) || pixels <= 0) {
        throw coded(new TypeError("blocks.system.rowHeight verwacht een positief aantal pixels of null."), "BLOCKS_INVALID_ARGUMENT");
    }
    return pixels;
}

// Elke fout draagt een vaste code naast haar zin; de zin mag veranderen, de
// code niet. Zo kan een toepassing of een agent op de oorzaak schakelen.
function coded(error, code) {
    error.code = code;
    return error;
}

function gridTooSmallError(message) {
    return coded(new RangeError(message), GRID_TOO_SMALL);
}

function normalizeRestoreGrid(options) {
    if (options === undefined) return null;
    if (!options || typeof options !== "object") {
        throw coded(new TypeError("blocks.system.restoreLayout(layout, options) verwacht een optieobject."), "BLOCKS_INVALID_ARGUMENT");
    }
    if (options.grid === undefined) return null;
    const columns = Number(options.grid?.columns);
    const rows = Number(options.grid?.rows);
    if (!Number.isInteger(columns) || columns < 1 || !Number.isInteger(rows) || rows < 1) {
        throw coded(new TypeError("restoreLayout(layout, { grid }) verwacht positieve gehele aantallen kolommen en rijen."), "BLOCKS_INVALID_ARGUMENT");
    }
    return { columns, rows };
}

function normalizeDockPosition(value, path = "blocks.system.dockPosition") {
    if (value === undefined) return "top";
    if (value === "top" || value === "bottom") return value;
    throw coded(new TypeError(`${path} verwacht "top" of "bottom".`), "BLOCKS_INVALID_ARGUMENT");
}

function normalizeLayoutSnapshot(value) {
    if (!value || typeof value !== "object" || value.version !== LAYOUT_VERSION || !Array.isArray(value.blocks)) {
        throw coded(new TypeError(`blocks.system.restoreLayout() verwacht layout version ${LAYOUT_VERSION}.`), "BLOCKS_LAYOUT_VERSION");
    }
    if (!Object.hasOwn(value, "layout")) {
        throw coded(new TypeError("blocks.system.restoreLayout() verwacht een expliciete layoutmodus."), "BLOCKS_LAYOUT_VERSION");
    }
    const layout = normalizeLayout(value.layout);
    const seen = new Set();
    const entries = value.blocks.map((entry) => {
        if (!entry || typeof entry !== "object") throw coded(new TypeError("Elk opgeslagen block verwacht een layoutobject."), "BLOCKS_INVALID_ARGUMENT");
        const id = String(entry.id || "");
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || seen.has(id)) {
            throw coded(new TypeError(`Ongeldig of dubbel opgeslagen block-id: ${id || "(leeg)"}`), "BLOCKS_INVALID_ID");
        }
        seen.add(id);
        const span = entry.span === undefined || entry.span === null
            ? null
            : Array.isArray(entry.span)
              ? entry.span.map(Number)
              : [];
        const place = entry.place === undefined || entry.place === null
            ? null
            : Array.isArray(entry.place)
              ? entry.place.map(Number)
              : [];
        if (span !== null && (span.length !== 2 || span.some((unit) => !Number.isInteger(unit) || unit < 1))) {
            throw coded(new TypeError(`Opgeslagen span van ${id} verwacht twee positieve gehele rastereenheden.`), "BLOCKS_INVALID_ARGUMENT");
        }
        if (place !== null && (place.length !== 2 || place.some((unit) => !Number.isInteger(unit) || unit < 1))) {
            throw coded(new TypeError(`Opgeslagen plaats van ${id} verwacht null of twee positieve gehele rastercoördinaten.`), "BLOCKS_INVALID_ARGUMENT");
        }
        return Object.freeze({ id, span, place, minimized: Boolean(entry.minimized), docked: Boolean(entry.docked), pinned: Boolean(entry.pinned) });
    });
    return Object.freeze({ layout, entries });
}

function normalizeColorArray(value) {
    const source = value === undefined ? EMPTY_COLOR_ARRAY : value;
    if (!Array.isArray(source)) {
        throw coded(new TypeError("blocks.system.colorArray verwacht een array met CSS-kleuren."), "BLOCKS_INVALID_ARGUMENT");
    }
    const colors = [];
    const seen = new Set();
    for (const value of source) {
        if (typeof value !== "string" || value.trim() === "") {
            throw coded(new TypeError("blocks.system.colorArray verwacht niet-lege CSS-kleuren als strings."), "BLOCKS_INVALID_ARGUMENT");
        }
        const color = value.trim();
        if (!seen.has(color)) {
            seen.add(color);
            colors.push(color);
        }
    }
    return Object.freeze(colors);
}

function resolveColorChannels(value, probe, context) {
    probe.style.color = String(value);
    if (!probe.style.color) return null;
    const resolved = globalThis.getComputedStyle(probe).color;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = resolved;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return { red, green, blue, alpha: alpha / 255 };
}

function compositeColor(foreground, background) {
    const alpha = foreground.alpha;
    return {
        red: foreground.red * alpha + background.red * (1 - alpha),
        green: foreground.green * alpha + background.green * (1 - alpha),
        blue: foreground.blue * alpha + background.blue * (1 - alpha),
        alpha: 1
    };
}

function colorLuminance(color) {
    const channel = (value) => {
        const unit = value / 255;
        return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color.red) + 0.7152 * channel(color.green) + 0.0722 * channel(color.blue);
}

function colorContrast(first, second) {
    const firstLuminance = colorLuminance(first);
    const secondLuminance = colorLuminance(second);
    return (Math.max(firstLuminance, secondLuminance) + 0.05) /
        (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function resolveReadableMenuColor(host, backgroundValue) {
    if (typeof document === "undefined" || typeof globalThis.getComputedStyle !== "function") return null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext?.("2d", { willReadFrequently: true });
    if (!context) return null;
    canvas.width = 1;
    canvas.height = 1;
    const probe = document.createElement("span");
    probe.hidden = true;
    host.appendChild(probe);
    try {
        const background = resolveColorChannels(backgroundValue, probe, context);
        const blockPaper = resolveColorChannels("var(--block-paper-color)", probe, context);
        const ink = resolveColorChannels("var(--blocks-ink-color)", probe, context);
        const paper = resolveColorChannels("var(--blocks-paper-color)", probe, context);
        if (!background || !blockPaper || !ink || !paper) return null;
        const opaqueBackground = compositeColor(background, blockPaper);
        return colorContrast(ink, opaqueBackground) >= colorContrast(paper, opaqueBackground)
            ? "var(--blocks-ink-color)"
            : "var(--blocks-paper-color)";
    } finally {
        probe.remove();
    }
}

function normalizeVariation(value, property, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
        throw coded(new TypeError(`blocks.system.${property} verwacht een getal van 0 tot en met 1.`), "BLOCKS_INVALID_ARGUMENT");
    }
    return value;
}

function assertColorVariationHasColors(colors, variation) {
    if (variation > 0 && colors.length === 0) {
        throw coded(new TypeError("blocks.system.colorVariation groter dan 0 verwacht minstens één CSS-kleur in colorArray."), "BLOCKS_INVALID_ARGUMENT");
    }
}

function normalizeFont(value) {
    if (value === null || value === undefined) return null;
    if (!value || typeof value !== "object") {
        throw coded(new TypeError("blocks.system.font verwacht null of een object met minstens family."), "BLOCKS_INVALID_ARGUMENT");
    }
    const family = String(value.family || "").trim();
    if (!family) throw coded(new TypeError("blocks.system.font.family mag niet leeg zijn."), "BLOCKS_INVALID_ARGUMENT");

    const href = value.href === undefined || value.href === null
        ? null
        : String(value.href).trim();
    if (href) {
        let url;
        try {
            url = new URL(href);
        } catch {
            throw coded(new TypeError("blocks.system.font.href verwacht een geldige absolute URL."), "BLOCKS_INVALID_ARGUMENT");
        }
        if (url.protocol !== "https:" && url.protocol !== "http:") {
            throw coded(new TypeError("blocks.system.font.href ondersteunt alleen http- en https-URL's."), "BLOCKS_INVALID_ARGUMENT");
        }
    }

    return Object.freeze({ href: href || null, family });
}

function quoteFontFamily(family) {
    return `"${family.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\n\r\f]/g, " ")}"`;
}

function loadFontStylesheet(href) {
    if (!href || typeof document === "undefined" || !document.head) return;
    const links = document.head.querySelectorAll?.('link[rel="stylesheet"]') || [];
    const exists = Array.from(links).some((link) =>
        link.getAttribute?.("href") === href || link.href === href
    );
    if (exists) return;

    const link = document.createElement("link");
    link.setAttribute("rel", "stylesheet");
    link.setAttribute("href", href);
    link.setAttribute("data-blocks-system-font", "");
    document.head.appendChild(link);
}

// Geeft elke titelbalk een uniek id, zodat het block zijn naam eraan ontleent.
let titleIdCounter = 0;

const DEFAULT_GRID_MODES = Object.freeze([
    Object.freeze({ name: "wide", minWidth: 1080 }),
    Object.freeze({ name: "medium", minWidth: 680 }),
    Object.freeze({ name: "compact", minWidth: 0 })
]);

function normalizeSearchText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\b(?:eerste|1ste)\b/g, "1e")
        .replace(/\b(?:tweede|2de)\b/g, "2e")
        .replace(/\b(?:derde|3de)\b/g, "3e");
}

function scoreSearchEntry({ title, page, text }, query) {
    if (page && page.startsWith(query) && /^(?:hoe|waar|wanneer|wat|wie)\b/.test(title)) return -1;
    if (title === query) return 0;
    if (title.startsWith(query)) return 1;
    if (new RegExp(`(^|\\s)${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) return 2;
    if (title.includes(query)) return 3;
    const words = query.split(/\s+/).filter((word) => word.length > 1);
    if (words.length > 1 && words.every((word) => title.includes(word))) return 3.5;
    const position = text.indexOf(query);
    if (position >= 0) return 4 + position / 100000;
    if (words.length > 1 && words.every((word) => text.includes(word))) return 5;
    return Number.POSITIVE_INFINITY;
}

function gridModeForWidth(width, modes = DEFAULT_GRID_MODES) {
    return modes.find((mode) => width >= mode.minWidth) || modes.at(-1);
}

function parsePositiveGridUnit(value, path) {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1) {
        throw coded(new TypeError(`${path} is geen positieve rastereenheid.`), "BLOCKS_INVALID_ARGUMENT");
    }
    return number;
}

function readSourceGrid(source, mode) {
    const fallbackColumns = mode === "compact" ? 1 : mode === "medium" ? 6 : 12;
    const rawCols = source.getAttribute(`data-grid-${mode}-columns`) ?? source.getAttribute("data-grid-columns") ?? fallbackColumns;
    const rawRows = source.getAttribute(`data-grid-${mode}-rows`) ?? source.getAttribute("data-grid-rows") ?? 1;
    return {
        columns: parsePositiveGridUnit(rawCols, `${mode}.columns`),
        rows: parsePositiveGridUnit(rawRows, `${mode}.rows`)
    };
}

function readBlockSpan(node, mode, gridColumns = Infinity) {
    const blockId = node.dataset.blockId || node.id || "block";
    const explicit = String(node.getAttribute(`data-block-span-${mode}`) || node.getAttribute("data-block-span") || "").trim();
    if (explicit) {
        const parts = explicit.split(/\s+/);
        if (parts.length !== 2) {
            throw coded(new TypeError(`${blockId}: span voor ${mode} ontbreekt.`), "BLOCKS_INVALID_ARGUMENT");
        }
        return [
            Math.min(gridColumns, parsePositiveGridUnit(parts[0], `${blockId}.${mode}.columns`)),
            parsePositiveGridUnit(parts[1], `${blockId}.${mode}.rows`)
        ];
    }
    const fallbackCols = node.getAttribute("data-span-columns") ?? 1;
    const fallbackRows = node.getAttribute("data-span-rows") ?? 1;
    return [
        Math.min(gridColumns, parsePositiveGridUnit(fallbackCols, `${blockId}.${mode}.columns`)),
        parsePositiveGridUnit(fallbackRows, `${blockId}.${mode}.rows`)
    ];
}

function extractBlockDescription(node) {
    const clone = node.cloneNode(true);
    clone.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => heading.remove());
    return clone.textContent.replace(/\s+/g, " ").trim().slice(0, 600);
}

function createChipSummaryNode(description) {
    const raw = String(description || "");
    const sentence = raw.match(/^.{20,140}?[.!?](?=\s|$)/)?.[0];
    const text = sentence || raw.slice(0, 120).replace(/\s+\S*$/, "");
    if (!text) return null;
    const node = document.createElement("p");
    node.textContent = text.length < raw.length && !sentence ? `${text}\u2026` : text;
    return node;
}

function createBlockCatalog(options = {}) {
    const definitions = new Map();
    const adapters = new Map();
    const mounts = new WeakMap();
    const catalogUrl = options.catalogUrl ? new URL(options.catalogUrl) : null;

    function requireMarkup(block) {
        if (typeof block.markup !== "string") {
            throw coded(new TypeError(`De html-adapter verwacht een markup-string op ${block.id}.`), "BLOCKS_INVALID_ARGUMENT");
        }
        return block.markup;
    }

    // Ingebouwde adapter voor kant-en-klare markup. markup is vertrouwde HTML
    // van de consument — dezelfde grens als add(content).
    adapters.set("html", Object.freeze({
        mount({ block, host }) {
            const node = document.createElement("div");
            node.innerHTML = requireMarkup(block);
            host.appendChild(node);
            return node;
        },
        snippet({ block }) {
            return requireMarkup(block);
        }
    }));

    function register(definition, registerOptions = {}) {
        const block = normalizeBlock(definition);
        if (definitions.has(block.id) && !registerOptions.replace) {
            throw coded(new Error(`Blok bestaat al: ${block.id}`), "BLOCKS_DUPLICATE_ID");
        }
        definitions.set(block.id, block);
    }

    function registerAdapter(id, adapter, registerOptions = {}) {
        const name = String(id || "");
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
            throw coded(new TypeError(`Ongeldig adapter-id: ${name || "(leeg)"}`), "BLOCKS_INVALID_ID");
        }
        if (!adapter || typeof adapter.mount !== "function") {
            throw coded(new TypeError(`Adapter ${name} heeft minstens een mount()-functie nodig.`), "BLOCKS_INVALID_ARGUMENT");
        }
        if (adapters.has(name) && !registerOptions.replace) {
            throw coded(new Error(`Adapter bestaat al: ${name}`), "BLOCKS_DUPLICATE_ID");
        }
        adapters.set(name, Object.freeze({ ...adapter }));
    }

    function get(id) {
        return definitions.get(String(id)) || null;
    }

    function list(filters = {}) {
        const query = normalizeSearchText(String(filters.query || "").trim());
        const matches = Array.from(definitions.values()).filter((block) => {
            if (filters.adapter && filters.adapter !== "all" && block.adapter !== filters.adapter) return false;
            if (filters.medium && filters.medium !== "all" && block.medium !== filters.medium) return false;
            if (filters.category && filters.category !== "all" && block.category !== filters.category) return false;
            if (!query) return true;
            const title = normalizeSearchText(block.label || block.id);
            const page = normalizeSearchText(block.url || block.category || "");
            const text = normalizeSearchText(
                [block.id, block.label, block.adapter, block.medium, block.category, block.description]
                    .filter(Boolean)
                    .join(" ")
            );
            return Number.isFinite(scoreSearchEntry({ title, page, text }, query));
        });
        if (!query) return matches;
        return matches.sort((first, second) => {
            const firstScore = scoreSearchEntry({
                title: normalizeSearchText(first.label || first.id),
                page: normalizeSearchText(first.url || first.category || ""),
                text: normalizeSearchText([first.id, first.label, first.adapter, first.medium, first.category, first.description].filter(Boolean).join(" "))
            }, query);
            const secondScore = scoreSearchEntry({
                title: normalizeSearchText(second.label || second.id),
                page: normalizeSearchText(second.url || second.category || ""),
                text: normalizeSearchText([second.id, second.label, second.adapter, second.medium, second.category, second.description].filter(Boolean).join(" "))
            }, query);
            return firstScore - secondScore;
        });
    }

    function unmount(target) {
        const host = resolveHost(target);
        const mounted = mounts.get(host);
        if (!mounted) return false;
        if (typeof mounted.adapter.unmount === "function") mounted.adapter.unmount(mounted);
        if (mounted.node.parentNode === host) host.removeChild(mounted.node);
        mounts.delete(host);
        host.removeAttribute("data-block-mounted");
        return true;
    }

    async function mount(id, target, overrides = {}) {
        const host = resolveHost(target);
        const block = get(id);
        if (!block) throw coded(new RangeError(`Onbekend blok: ${id}`), "BLOCKS_UNKNOWN_BLOCK");
        const adapter = adapters.get(block.adapter);
        if (!adapter) throw coded(new Error(`Geen adapter geregistreerd voor ${block.id}: ${block.adapter}`), "BLOCKS_UNKNOWN_ADAPTER");
        const settings = { ...block.defaults, ...overrides };
        const context = { block, host, settings, adapter };
        if (typeof adapter.ready === "function") await adapter.ready(context);
        unmount(host);
        const result = await adapter.mount(context);
        const node = result && result.node ? result.node : result;
        if (!(node instanceof Element) || node.parentNode !== host) {
            throw coded(new TypeError(`Adapter ${block.adapter} moet een gemount root-element teruggeven.`), "BLOCKS_ADAPTER_RESULT");
        }
        const mounted = { ...context, node };
        mounts.set(host, mounted);
        host.setAttribute("data-block-mounted", block.id);
        return node;
    }

    function remount(id, target, overrides = {}) {
        return mount(id, target, overrides);
    }

    function snippet(id, overrides = {}) {
        const block = get(id);
        if (!block) throw coded(new RangeError(`Onbekend blok: ${id}`), "BLOCKS_UNKNOWN_BLOCK");
        const adapter = adapters.get(block.adapter);
        if (!adapter || typeof adapter.snippet !== "function") {
            throw coded(new Error(`Adapter ${block.adapter} levert geen snippet voor ${block.id}.`), "BLOCKS_UNKNOWN_ADAPTER");
        }
        return adapter.snippet({ block, settings: { ...block.defaults, ...overrides } });
    }

    function address(id) {
        const block = get(id);
        if (!block) throw coded(new RangeError(`Onbekend blok: ${id}`), "BLOCKS_UNKNOWN_BLOCK");
        const fallbackUrl = typeof window !== "undefined" ? window.location.href : null;
        const base = catalogUrl || fallbackUrl;
        let url;
        if (block.url) {
            try {
                url = new URL(block.url, base || undefined);
            } catch {
                if (!base) throw coded(new Error("Voor address() is een catalogUrl nodig."), "BLOCKS_NO_CATALOG_URL");
                throw coded(new TypeError(`Ongeldige blok-url voor ${id}: ${block.url}`), "BLOCKS_INVALID_ARGUMENT");
            }
        } else {
            if (!base) throw coded(new Error("Voor address() is een catalogUrl nodig."), "BLOCKS_NO_CATALOG_URL");
            url = new URL(base);
            // Alleen op het catalogus-/paginapad is component een eigen
            // routeringsparameter; een consumer-eigen blok-url blijft intact.
            url.searchParams.delete("component");
        }
        url.searchParams.set("block", id);
        return url.href;
    }

    function listAdapters() {
        return Array.from(adapters.keys());
    }

    return Object.freeze({
        address,
        get,
        list,
        listAdapters,
        mount,
        register,
        registerAdapter,
        remount,
        snippet,
        unmount
    });
}

export function createBlocksSystem(options = {}) {
    if (Object.hasOwn(options, "colorVary")) {
        throw coded(new TypeError("blocks.system.colorVary heet nu colorVariation."), "BLOCKS_RETIRED_OPTION");
    }
    rejectRetiredLayoutOptions(options);
    const catalog = createBlockCatalog({ catalogUrl: options.catalogUrl });
    const { address, get, list, listAdapters, mount, remount, snippet, unmount } = catalog;
    const objects = new Map();
    const objectLayouts = new Map();
    const objectLayoutSetters = new Map();
    const menuInteractionSetters = new Map();
    const resizeInteractionSetters = new Map();
    const dockedReturnIndices = new Map();
    // De toestand van elk block op het moment van add(), in add-volgorde;
    // reset() zet daarnaar terug.
    const baselines = new Map();
    const randomSource = typeof options.random === "function" ? options.random : Math.random;
    if (options.onIssue !== undefined && options.onIssue !== null && typeof options.onIssue !== "function") {
        throw coded(new TypeError("blocks.system.onIssue verwacht een functie."), "BLOCKS_INVALID_ARGUMENT");
    }
    const issueListener = options.onIssue || null;
    // Opruimers van hydrate() en bindSearch(); destroy() roept ze aan.
    const teardowns = new Set();
    // Binnen batch() wachten de events; mute zwijgt ze tijdens destroy().
    let batchDepth = 0;
    let batchQueue = [];
    let eventsMuted = false;
    let surface = null;
    let dock = null;
    // Eén verborgen live-regio per systeem: zegt een schermlezer wat het
    // toetsenbord verplaatste of wat kopiëren deed.
    let statusNode = null;
    let columns = 1;
    // setGrid() zet een minimum; de inhoud bepaalt het werkelijke aantal rijen.
    let minRows = 1;
    let rows = 1;
    const layoutMode = normalizeLayout(options.layout);
    let rowHeightState = normalizeRowHeight(options.rowHeight);
    if (rowHeightState !== null && layoutMode === "free") {
        throw coded(new TypeError("blocks.system.rowHeight vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
    }
    let dockPositionState = normalizeDockPosition(options.dockPosition);
    let draggableEnabled = options.draggable === undefined ? true : Boolean(options.draggable);
    let resizableEnabled = options.resizable === undefined ? false : Boolean(options.resizable);
    if (resizableEnabled && layoutMode !== "flow-grid") {
        throw coded(new TypeError("blocks.system.resizable kan alleen true zijn bij layout: flow-grid."), "BLOCKS_WRONG_LAYOUT");
    }
    let fontState = normalizeFont(options.font);
    const labels = normalizeLabels(options.labels);
    const blockDefaults = normalizeBlockDefaults(options.blockDefaults);
    let variantMode = normalizeVariant(options.variant);
    let colorArrayState = normalizeColorArray(options.colorArray);
    let colorVariationState = normalizeVariation(options.colorVariation, "colorVariation", 0);
    let inversionVariationState = normalizeVariation(options.inversionVariation, "inversionVariation", DEFAULT_INVERSION_VARIATION);
    assertColorVariationHasColors(colorArrayState, colorVariationState);
    let objectIndex = 0;
    let api;

    // Wat stil geweigerd of overgeslagen wordt, gaat naar onIssue. Zonder
    // onIssue verandert er niets aan het gedrag.
    function report(code, message, extra = {}) {
        if (!issueListener) return;
        issueListener(Object.freeze({ code, message, ...extra }));
    }

    function publish(name, detail) {
        if (eventsMuted || !surface || typeof surface.dispatchEvent !== "function") return;
        if (batchDepth > 0) {
            batchQueue.push({ event: name, detail });
            return;
        }
        surface.dispatchEvent(new CustomEvent(name, { detail }));
    }

    function resolveAppearance(value) {
        const name = normalizeVariant(value);
        if (name !== "random") return { variant: name, color: null };
        const raw = Number(randomSource());
        const unit = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999999, raw)) : 0;
        if (colorVariationState > 0 && unit < colorVariationState) {
            const colorUnit = unit / colorVariationState;
            return {
                variant: "color",
                color: colorArrayState[Math.floor(colorUnit * colorArrayState.length)]
            };
        }
        const monochromeUnit = colorVariationState === 0
            ? unit
            : (unit - colorVariationState) / (1 - colorVariationState);
        return {
            variant: monochromeUnit >= 1 - inversionVariationState ? "inverse" : "regular",
            color: null
        };
    }

    function register(definition, registerOptions = {}) {
        catalog.register(definition, registerOptions);
        return api;
    }

    function registerAdapter(id, adapter, registerOptions = {}) {
        catalog.registerAdapter(id, adapter, registerOptions);
        return api;
    }

    function applyFontState() {
        loadFontStylesheet(fontState?.href);
        if (!surface) return;
        if (fontState) {
            surface.style.setProperty("--blocks-font-family", quoteFontFamily(fontState.family));
        } else {
            surface.style.removeProperty("--blocks-font-family");
        }
    }

    function applySurfaceState() {
        if (!surface) return;
        surface.classList.add("blocks-system-surface");
        surface.setAttribute("data-blocks-system", "");
        surface.setAttribute("data-layout", layoutMode);
        surface.setAttribute("data-draggable", String(draggableEnabled));
        surface.setAttribute("data-resizable", String(resizableEnabled));
        surface.setAttribute("data-blocks-dock-position", dockPositionState);
        surface.style.setProperty("--blocks-columns", String(columns));
        if (rowHeightState === null) {
            surface.style.removeProperty("--blocks-row-height");
            surface.removeAttribute("data-row-height");
        } else {
            surface.style.setProperty("--blocks-row-height", `${rowHeightState}px`);
            surface.setAttribute("data-row-height", "");
        }
        syncRows();
        syncDockSpace();
        applyFontState();
        for (const syncMenuInteraction of menuInteractionSetters.values()) syncMenuInteraction();
        for (const syncResizeInteraction of resizeInteractionSetters.values()) syncResizeInteraction();
    }

    function gridMetrics() {
        const style = getComputedStyle(surface);
        const bounds = surface.getBoundingClientRect();
        const pixelTracks = (value) => Array.from(String(value || "").matchAll(/(-?\d*\.?\d+)px/g), (match) => Number(match[1]));
        const columnTracks = pixelTracks(style.gridTemplateColumns);
        const rowTracks = pixelTracks(style.gridTemplateRows);
        const columnGap = Number.parseFloat(style.columnGap) || 0;
        const rowGap = Number.parseFloat(style.rowGap) || 0;
        const left = bounds.left + (Number.parseFloat(style.borderLeftWidth) || 0) + (Number.parseFloat(style.paddingLeft) || 0);
        const top = bounds.top + (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.paddingTop) || 0);
        return {
            left,
            top,
            columns: columnTracks.length || columns,
            columnStep: (columnTracks[0] || bounds.width / Math.max(1, columns)) + columnGap,
            rowStep: (rowTracks[0] || bounds.height / Math.max(1, rows)) + rowGap,
        };
    }

    // De rastervoetafdruk van een block zoals het raster hem nu ziet: een
    // geminimaliseerd block houdt zijn kolommen maar bezet één rij.
    function effectiveLayoutOf(id) {
        const layout = objectLayouts.get(id);
        if (!layout) return null;
        const block = objects.get(id);
        return { ...layout, rows: block?.minimized ? 1 : layout.rows };
    }

    // Alleen blocks die echt in het raster staan: niet gedockt, niet verborgen.
    function occupiedLayoutOf(id) {
        const block = objects.get(id);
        if (!block || block.docked || block.element.hidden) return null;
        return effectiveLayoutOf(id);
    }

    // Emuleert de spaarzame CSS-autoplaatsing in DOM-volgorde om te weten
    // hoeveel rijen de inhoud werkelijk nodig heeft.
    function requiredRows() {
        if (!surface || layoutMode === "free") return 1;
        const occupied = new Set();
        const key = (column, row) => `${column}:${row}`;
        let last = 1;
        const occupy = (layout, column, row) => {
            for (let y = row; y < row + layout.rows; y += 1) {
                for (let x = column; x < column + layout.columns; x += 1) occupied.add(key(x, y));
            }
            last = Math.max(last, row + layout.rows - 1);
        };
        const items = directObjectElements()
            .map((element) => occupiedLayoutOf(element.getAttribute("data-block-object")))
            .filter(Boolean);
        for (const layout of items) {
            if (layout.column !== null && layout.row !== null) occupy(layout, layout.column, layout.row);
        }
        let cursorColumn = 1;
        let cursorRow = 1;
        for (const layout of items) {
            if (layout.column !== null && layout.row !== null) continue;
            const width = Math.min(layout.columns, columns);
            let column = cursorColumn;
            let row = cursorRow;
            for (;;) {
                if (column + width - 1 > columns) {
                    column = 1;
                    row += 1;
                    continue;
                }
                let fits = true;
                for (let y = row; y < row + layout.rows && fits; y += 1) {
                    for (let x = column; x < column + width; x += 1) {
                        if (occupied.has(key(x, y))) {
                            fits = false;
                            break;
                        }
                    }
                }
                if (fits) break;
                column += 1;
            }
            occupy({ columns: width, rows: layout.rows }, column, row);
            cursorColumn = column + width;
            cursorRow = row;
            if (cursorColumn > columns) {
                cursorColumn = 1;
                cursorRow += 1;
            }
        }
        return last;
    }

    function syncRows() {
        const previousRows = rows;
        rows = Math.max(minRows, requiredRows());
        if (surface) surface.style.setProperty("--blocks-rows", String(rows));
        if (rows !== previousRows) emitChange({ type: "grid" });
    }

    // De dockrail krijgt eigen ruimte boven het raster in plaats van eroverheen.
    function syncDockSpace() {
        if (!surface) return;
        if (dock && dock.parentElement === surface && dock.children.length > 0) {
            const height = dock.offsetHeight || 22;
            surface.setAttribute("data-blocks-dock", "true");
            surface.style.setProperty("--blocks-dock-height", `${height}px`);
        } else {
            surface.removeAttribute("data-blocks-dock");
            surface.style.removeProperty("--blocks-dock-height");
        }
    }

    // Een block dat naar zijn oude vaste adres terugkeert terwijl dat intussen
    // bezet is, laat het adres los en stroomt naar de eerstvolgende vrije cel.
    function releasePlaceWhenTaken(id, layout, applyLayout) {
        if (layoutMode !== "fixed-grid" || layout.column === null || layout.row === null) return;
        const taken = Array.from(objectLayouts.keys()).some((otherId) => {
            if (otherId === id) return false;
            const other = occupiedLayoutOf(otherId);
            return other && other.column !== null && other.row !== null && layoutsOverlap(layout, other);
        });
        if (taken) applyLayout({ columns: layout.columns, rows: layout.rows, column: null, row: null });
    }

    function createDragController() {
        let dragState = null;
        let pointerFallbackTarget = null;
        const dragAnimations = new Set();

        function directObjects() {
            if (!surface) return [];
            return Array.from(surface.children).filter((element) => element.matches?.(".blocks-system-object"));
        }

        function emitReorder(detail) {
            if (detail.input === "keyboard") {
                const ordered = directObjects();
                announce(formatLabel(labels.moved, {
                    title: objects.get(detail.id)?.title || detail.id,
                    position: ordered.findIndex((element) => element.getAttribute("data-block-object") === detail.id) + 1,
                    total: ordered.length
                }));
            }
            publish("blocks:reorder", {
                id: detail.id,
                input: detail.input,
                mode: detail.mode,
                key: detail.key ?? null,
                fromIndex: detail.fromIndex ?? null,
                toIndex: detail.toIndex ?? null,
                from: detail.from ?? null,
                to: detail.to ?? null,
                direction: detail.direction ?? "still",
            });
        }

        function gridLayoutSnapshot(elements, metrics) {
            // Een verborgen block heeft geen rastervak; het behoudt zijn eigen plaats.
            return elements.filter((element) => !element.hidden).map((element) => {
                const id = element.getAttribute("data-block-object");
                const layout = objectLayouts.get(id) || { columns: 1, rows: 1 };
                const bounds = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return {
                    id,
                    element,
                    col: Math.max(0, Math.round((bounds.left - metrics.left) / metrics.columnStep)),
                    row: Math.max(0, Math.round((bounds.top - metrics.top) / metrics.rowStep)),
                    width: Number.parseInt(style.getPropertyValue("--block-span-columns"), 10) || layout.columns,
                    height: Number.parseInt(style.getPropertyValue("--block-span-rows"), 10) || layout.rows,
                };
            });
        }

        function gridLayoutsOverlap(first, second) {
            return (
                first.col < second.col + second.width &&
                first.col + first.width > second.col &&
                first.row < second.row + second.height &&
                first.row + first.height > second.row
            );
        }

        function pushedGridLayouts(priority, layouts) {
            // De drop blijft staan; botsingen zakken kolomvast en cascaderen omlaag.
            const placed = [priority];
            const rest = layouts
                .filter((layout) => layout !== priority)
                .sort((first, second) => first.row - second.row || first.col - second.col);
            for (const layout of rest) {
                while (placed.some((placedLayout) => gridLayoutsOverlap(layout, placedLayout))) layout.row += 1;
                placed.push(layout);
            }
            return placed;
        }

        function showGridLanding(current, col, row) {
            current.targetCol = Math.max(0, Math.min(current.metrics.columns - current.draggedLayout.width, col));
            current.targetRow = Math.max(0, row);
            const targetLeft = current.metrics.left + current.targetCol * current.metrics.columnStep;
            const targetTop = current.metrics.top + current.targetRow * current.metrics.rowStep;
            current.preview.style.setProperty("--blocks-preview-x", `${targetLeft - current.previewOrigin.left}px`);
            current.preview.style.setProperty("--blocks-preview-y", `${targetTop - current.previewOrigin.top}px`);
            const deltaX = current.targetCol - current.draggedLayout.col;
            const deltaY = current.targetRow - current.draggedLayout.row;
            current.previewDirection =
                Math.abs(deltaY) >= Math.abs(deltaX)
                    ? deltaY > 0
                        ? "down"
                        : deltaY < 0
                          ? "up"
                          : "still"
                    : deltaX > 0
                      ? "right"
                      : "left";
            current.preview.setAttribute("data-drop-direction", current.previewDirection);
            const target = {
                ...current.draggedLayout,
                col: current.targetCol,
                row: current.targetRow,
            };
            const pushes = current.gridLayouts.some(
                (layout) => layout !== current.draggedLayout && gridLayoutsOverlap(target, layout),
            );
            if (pushes) current.preview.setAttribute("data-drop-state", "push");
            else current.preview.removeAttribute("data-drop-state");
        }

        function applyGridOrder(elements, placed) {
            // Verborgen blocks nemen niet deel aan het raster, maar houden hun
            // relatieve plek in de DOM-volgorde zodat een filter ze niet vooraan zet.
            let cursor = 0;
            for (const element of elements) {
                const next = element.hidden ? element : placed[cursor++]?.element;
                if (next) surface.appendChild(next);
            }
        }

        function commitGridDrop(current) {
            const moved =
                current.targetCol !== current.draggedLayout.col || current.targetRow !== current.draggedLayout.row;
            if (!moved) return false;
            current.draggedLayout.col = current.targetCol;
            current.draggedLayout.row = current.targetRow;
            const placed = pushedGridLayouts(current.draggedLayout, current.gridLayouts);
            for (const layout of placed) {
                objectLayoutSetters.get(layout.id)?.(layout.col + 1, layout.row + 1);
            }
            placed.sort((first, second) => first.row - second.row || first.col - second.col);
            applyGridOrder(current.objects, placed);
            applySurfaceState();
            current.targetIndex = directObjects().indexOf(current.shell);
            return true;
        }

        function moveGridWithKeyboard(shell, key) {
            finishDragAnimations();
            const elements = directObjects();
            const metrics = gridMetrics();
            const layouts = gridLayoutSnapshot(elements, metrics);
            const dragged = layouts.find((layout) => layout.element === shell);
            const from = { col: dragged.col, row: dragged.row };
            const fromIndex = elements.indexOf(shell);
            if (key === "ArrowLeft") dragged.col = Math.max(0, dragged.col - 1);
            if (key === "ArrowRight") dragged.col = Math.min(metrics.columns - dragged.width, dragged.col + 1);
            if (key === "ArrowUp") dragged.row = Math.max(0, dragged.row - 1);
            if (key === "ArrowDown") dragged.row += 1;
            if (dragged.col === from.col && dragged.row === from.row) return false;

            const before = new Map(elements.map((element) => [element, element.getBoundingClientRect()]));
            const placed = pushedGridLayouts(dragged, layouts);
            for (const layout of placed) objectLayoutSetters.get(layout.id)?.(layout.col + 1, layout.row + 1);
            placed.sort((first, second) => first.row - second.row || first.col - second.col);
            applyGridOrder(elements, placed);
            applySurfaceState();
            shell.querySelector(":scope > .blocks-system-menu > .blocks-system-title")?.focus({ preventScroll: true });
            animateDragSettlement(elements, before);
            emitReorder({
                id: shell.getAttribute("data-block-object"),
                input: "keyboard",
                mode: "grid",
                key,
                fromIndex,
                toIndex: directObjects().indexOf(shell),
                from: { column: from.col + 1, row: from.row + 1 },
                to: { column: dragged.col + 1, row: dragged.row + 1 },
                direction: key.replace("Arrow", "").toLowerCase(),
            });
            return true;
        }

        function finishDragAnimations() {
            for (const animation of dragAnimations) {
                try {
                    animation.finish();
                } catch {
                    animation.cancel();
                }
            }
            dragAnimations.clear();
        }

        function animateDragSettlement(elements, before) {
            // FLIP zonder CSS-transition: alle betrokken blocks settelen als één drop.
            if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            for (const element of elements) {
                if (element.parentElement !== surface || typeof element.animate !== "function") continue;
                const from = before.get(element);
                const to = element.getBoundingClientRect();
                if (!from) continue;
                const deltaX = from.left - to.left;
                const deltaY = from.top - to.top;
                if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5) continue;
                const animation = element.animate([{ translate: `${deltaX}px ${deltaY}px` }, { translate: "0 0" }], {
                    duration: DRAG_SETTLE_DURATION,
                    easing: DRAG_SETTLE_EASING,
                });
                dragAnimations.add(animation);
                animation.finished.catch(() => {}).finally(() => dragAnimations.delete(animation));
            }
        }

        function measureLandingSlots(preview, shell, objects) {
            const slots = [];
            for (let index = 0; index <= objects.length; index += 1) {
                const reference = objects[index] || null;
                surface.insertBefore(preview, reference);
                const bounds = preview.getBoundingClientRect();
                slots.push({ index, reference, left: bounds.left, top: bounds.top });
            }
            surface.insertBefore(preview, shell);
            return slots;
        }

        function closestLandingSlot(current, left, top) {
            const deltaX = left - current.startLeft;
            const deltaY = top - current.startTop;
            const vertical = Math.abs(deltaY) >= Math.abs(deltaX);
            const direction = Math.sign(vertical ? deltaY : deltaX);
            let best = current.slots[0];
            let bestDistance = Number.POSITIVE_INFINITY;
            for (const slot of current.slots) {
                const distance = Math.hypot(left - slot.left, top - slot.top);
                const directionalTie =
                    Math.abs(distance - bestDistance) <= 0.5 &&
                    direction !== 0 &&
                    direction * (slot.index - best.index) > 0;
                if (distance < bestDistance - 0.5 || directionalTie) {
                    best = slot;
                    bestDistance = distance;
                }
            }

            const active = current.slots[current.targetIndex];
            if (!active || active.index === best.index) return best;
            const activeDistance = Math.hypot(left - active.left, top - active.top);
            const hysteresis = Math.max(4, Math.min(12, Math.min(current.width, current.height) * 0.06));
            return bestDistance + hysteresis < activeDistance ? best : active;
        }

        function rectanglesOverlap(first, second) {
            return (
                first.left < second.right - 0.5 &&
                first.right > second.left + 0.5 &&
                first.top < second.bottom - 0.5 &&
                first.bottom > second.top + 0.5
            );
        }

        function showLandingSlot(current, slot) {
            current.targetIndex = slot.index;
            current.targetReference = slot.reference;
            current.preview.style.setProperty("--blocks-preview-x", `${slot.left - current.previewOrigin.left}px`);
            current.preview.style.setProperty("--blocks-preview-y", `${slot.top - current.previewOrigin.top}px`);

            const deltaX = slot.left - current.previewOrigin.left;
            const deltaY = slot.top - current.previewOrigin.top;
            const direction =
                Math.abs(deltaY) >= Math.abs(deltaX)
                    ? deltaY > 0.5
                        ? "down"
                        : deltaY < -0.5
                          ? "up"
                          : "still"
                    : deltaX > 0.5
                      ? "right"
                      : "left";
            current.preview.setAttribute("data-drop-direction", direction);
            const landing = {
                left: slot.left,
                top: slot.top,
                right: slot.left + current.width,
                bottom: slot.top + current.height,
            };
            const pushes =
                direction === "down" && current.occupied.some((bounds) => rectanglesOverlap(landing, bounds));
            if (pushes) current.preview.setAttribute("data-drop-state", "push");
            else current.preview.removeAttribute("data-drop-state");
        }

        function stopDragging(pointerId, commit = false) {
            if (!dragState || (pointerId !== undefined && dragState.pointerId !== pointerId)) return;
            const current = dragState;
            dragState = null;
            removePointerFallback();
            const animatedObjects = current.objects.filter((element) => element.parentElement === surface);
            const before = new Map(animatedObjects.map((element) => [element, element.getBoundingClientRect()]));
            let changed = false;
            if (commit && current.preview.parentElement === surface) {
                if (current.mode === "grid") {
                    changed = commitGridDrop(current);
                } else {
                    const reference =
                        current.targetReference?.parentElement === surface ? current.targetReference : null;
                    surface.insertBefore(current.shell, reference);
                    changed = current.targetIndex !== current.originalIndex;
                }
            }
            current.preview.remove();
            current.shell.classList.remove("is-dragging");
            for (const property of [
                "--blocks-drag-left",
                "--blocks-drag-top",
                "--blocks-drag-width",
                "--blocks-drag-height",
            ]) {
                current.shell.style.removeProperty(property);
            }
            if (surface) surface.removeAttribute("data-dragging");
            if (current.handle.hasPointerCapture?.(current.pointerId)) {
                current.handle.releasePointerCapture(current.pointerId);
            }
            animateDragSettlement(animatedObjects, before);
            if (commit && changed && surface) {
                emitReorder({
                    id: current.shell.getAttribute("data-block-object"),
                    input: "pointer",
                    mode: current.mode,
                    fromIndex: current.originalIndex,
                    toIndex: current.targetIndex,
                    from: current.fromPosition,
                    to: current.mode === "grid" ? { column: current.targetCol + 1, row: current.targetRow + 1 } : null,
                    direction: current.previewDirection,
                });
            }
        }

        function addPointerFallback() {
            if (pointerFallbackTarget || typeof window !== "object") return;
            pointerFallbackTarget = window;
            pointerFallbackTarget.addEventListener("pointermove", moveDragging);
            pointerFallbackTarget.addEventListener("pointerup", finishDragging);
            pointerFallbackTarget.addEventListener("pointercancel", finishDragging);
        }

        function removePointerFallback() {
            if (!pointerFallbackTarget) return;
            pointerFallbackTarget.removeEventListener("pointermove", moveDragging);
            pointerFallbackTarget.removeEventListener("pointerup", finishDragging);
            pointerFallbackTarget.removeEventListener("pointercancel", finishDragging);
            pointerFallbackTarget = null;
        }

        function startDragging(event) {
            if (!draggableEnabled || event.button !== 0 || !surface) return;
            if (!(event.target instanceof Element)) return;
            if (event.target.closest("button, a, input, select, textarea")) return;
            const handle = event.target.closest(".blocks-system-menu");
            const shell = handle?.closest(".blocks-system-object");
            if (!handle || !shell || shell.parentElement !== surface) return;
            if (shell.getAttribute("data-block-draggable") !== "true") return;

            stopDragging();
            finishDragAnimations();
            const bounds = shell.getBoundingClientRect();
            const computed = getComputedStyle(shell);
            const preview = document.createElement("div");
            preview.className = "blocks-system-drop-preview";
            preview.setAttribute("aria-hidden", "true");
            preview.style.setProperty(
                "--block-span-columns",
                computed.getPropertyValue("--block-span-columns").trim() || "1",
            );
            preview.style.setProperty(
                "--block-span-rows",
                computed.getPropertyValue("--block-span-rows").trim() || "1",
            );
            preview.style.setProperty("--block-column", computed.getPropertyValue("--block-column").trim() || "auto");
            preview.style.setProperty("--block-row", computed.getPropertyValue("--block-row").trim() || "auto");
            preview.style.width = `${bounds.width}px`;
            preview.style.height = `${bounds.height}px`;
            surface.setAttribute("data-dragging", shell.getAttribute("data-block-object") || "");
            surface.insertBefore(preview, shell);

            shell.style.setProperty("--blocks-drag-left", `${bounds.left}px`);
            shell.style.setProperty("--blocks-drag-top", `${bounds.top}px`);
            shell.style.setProperty("--blocks-drag-width", `${bounds.width}px`);
            shell.style.setProperty("--blocks-drag-height", `${bounds.height}px`);
            shell.classList.add("is-dragging");

            const allObjects = directObjects();
            const originalIndex = allObjects.indexOf(shell);
            const otherObjects = allObjects.filter((element) => element !== shell);
            const previewBounds = preview.getBoundingClientRect();
            const commonState = {
                pointerId: event.pointerId,
                shell,
                handle,
                preview,
                offsetX: event.clientX - bounds.left,
                offsetY: event.clientY - bounds.top,
                startLeft: bounds.left,
                startTop: bounds.top,
                width: bounds.width,
                height: bounds.height,
                objects: allObjects,
                originalIndex,
                targetIndex: originalIndex,
                previewOrigin: { left: previewBounds.left, top: previewBounds.top },
                previewDirection: "still",
            };
            if (layoutMode === "fixed-grid") {
                // Een vast raster is ruimtelijk; free en flow-grid bewaren alleen de DOM-volgorde.
                const metrics = gridMetrics();
                const gridLayouts = gridLayoutSnapshot(allObjects, metrics);
                const draggedLayout = gridLayouts.find((layout) => layout.element === shell);
                dragState = {
                    ...commonState,
                    mode: "grid",
                    metrics,
                    gridLayouts,
                    draggedLayout,
                    fromPosition: { column: draggedLayout.col + 1, row: draggedLayout.row + 1 },
                    targetCol: draggedLayout.col,
                    targetRow: draggedLayout.row,
                };
                showGridLanding(dragState, draggedLayout.col, draggedLayout.row);
            } else {
                const slots = measureLandingSlots(preview, shell, otherObjects);
                const restoredPreviewBounds = preview.getBoundingClientRect();
                dragState = {
                    ...commonState,
                    mode: "flow",
                    slots,
                    occupied: otherObjects.map((element) => element.getBoundingClientRect()),
                    targetReference: slots[originalIndex]?.reference || null,
                    previewOrigin: { left: restoredPreviewBounds.left, top: restoredPreviewBounds.top },
                };
                showLandingSlot(dragState, slots[originalIndex]);
            }
            let pointerCaptured = false;
            if (typeof handle.setPointerCapture === "function") {
                try {
                    handle.setPointerCapture(event.pointerId);
                    pointerCaptured = handle.hasPointerCapture?.(event.pointerId) ?? true;
                } catch {
                    pointerCaptured = false;
                }
            }
            if (!pointerCaptured) addPointerFallback();
            event.preventDefault();
        }

        function moveDragging(event) {
            if (!dragState || dragState.pointerId !== event.pointerId || !surface) return;
            event.preventDefault();
            const left = event.clientX - dragState.offsetX;
            const top = event.clientY - dragState.offsetY;
            dragState.shell.style.setProperty("--blocks-drag-left", `${left}px`);
            dragState.shell.style.setProperty("--blocks-drag-top", `${top}px`);
            if (dragState.mode === "grid") {
                const col = Math.round((left - dragState.metrics.left) / dragState.metrics.columnStep);
                const row = Math.round((top - dragState.metrics.top) / dragState.metrics.rowStep);
                showGridLanding(dragState, col, row);
            } else {
                const slot = closestLandingSlot(dragState, left, top);
                showLandingSlot(dragState, slot);
                dragState.previewDirection = dragState.preview.getAttribute("data-drop-direction") || "still";
            }
        }

        function finishDragging(event) {
            stopDragging(event.pointerId, event.type === "pointerup");
        }

        function moveWithKeyboard(event) {
            if (!draggableEnabled || !surface || !(event.target instanceof Element)) return;
            const activates = event.key === "Enter" || event.key === " ";
            if (!activates && !new Set(["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]).has(event.key)) return;
            const handle = event.target.closest(".blocks-system-title");
            const shell = handle?.closest(".blocks-system-object");
            if (!handle || event.target !== handle || !shell || shell.parentElement !== surface) return;
            if (shell.getAttribute("data-block-draggable") !== "true") return;

            // De titel is een knop: Enter of spatie zegt waar het block staat
            // en hoe het verder kan. Er verschuift niets.
            if (activates) {
                event.preventDefault();
                const ordered = directObjects();
                const id = shell.getAttribute("data-block-object");
                announce(`${formatLabel(labels.moved, {
                    title: objects.get(id)?.title || id,
                    position: ordered.indexOf(shell) + 1,
                    total: ordered.length
                })}. ${labels.move}`);
                return;
            }

            if (layoutMode === "fixed-grid") {
                if (!moveGridWithKeyboard(shell, event.key)) return;
                event.preventDefault();
                return;
            }

            const previous = shell.previousElementSibling;
            const next = shell.nextElementSibling;
            const fromIndex = directObjects().indexOf(shell);
            if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                if (!previous) return;
                surface.insertBefore(shell, previous);
            } else {
                if (!next) return;
                surface.insertBefore(shell, next.nextElementSibling);
            }
            event.preventDefault();
            emitReorder({
                id: shell.getAttribute("data-block-object"),
                input: "keyboard",
                mode: "flow",
                key: event.key,
                fromIndex,
                toIndex: directObjects().indexOf(shell),
                direction: event.key.replace("Arrow", "").toLowerCase(),
            });
        }

        function bindSurfaceEvents(target) {
            target.addEventListener("pointerdown", startDragging);
            target.addEventListener("pointermove", moveDragging);
            target.addEventListener("pointerup", finishDragging);
            target.addEventListener("pointercancel", finishDragging);
            target.addEventListener("lostpointercapture", finishDragging);
            target.addEventListener("keydown", moveWithKeyboard);
        }

        function unbindSurfaceEvents(target) {
            removePointerFallback();
            target.removeEventListener("pointerdown", startDragging);
            target.removeEventListener("pointermove", moveDragging);
            target.removeEventListener("pointerup", finishDragging);
            target.removeEventListener("pointercancel", finishDragging);
            target.removeEventListener("lostpointercapture", finishDragging);
            target.removeEventListener("keydown", moveWithKeyboard);
        }

        return Object.freeze({
            bind: bindSurfaceEvents,
            stop: stopDragging,
            unbind: unbindSurfaceEvents,
        });
    }

    const drag = createDragController();

    function ensureStatus() {
        if (statusNode?.isConnected || typeof document === "undefined" || !document.body) return statusNode;
        statusNode = document.createElement("p");
        statusNode.className = "blocks-system-status";
        statusNode.setAttribute("role", "status");
        document.body.appendChild(statusNode);
        return statusNode;
    }

    function announce(text) {
        const node = ensureStatus();
        if (!node) return;
        // Dezelfde tekst twee keer na elkaar wordt anders niet opnieuw voorgelezen.
        node.textContent = node.textContent === text ? `${text}\u00a0` : text;
    }

    // Haalt alles wat het systeem op het veld zette er weer af.
    function releaseSurface() {
        if (!surface) return;
        drag.stop();
        drag.unbind(surface);
        surface.classList.remove("blocks-system-surface");
        surface.removeAttribute("data-blocks-system");
        surface.removeAttribute("data-layout");
        surface.removeAttribute("data-draggable");
        surface.removeAttribute("data-resizable");
        surface.style.removeProperty("--blocks-columns");
        surface.style.removeProperty("--blocks-rows");
        surface.style.removeProperty("--blocks-row-height");
        surface.removeAttribute("data-row-height");
        surface.removeAttribute("data-blocks-dock");
        surface.style.removeProperty("--blocks-dock-height");
        surface.style.removeProperty("--blocks-font-family");
    }

    // Ruimt het hele systeem op: wat hydrate() en bindSearch() opzetten, alle
    // blocks en het veld. Daarna kan hetzelfde systeem opnieuw beginnen met
    // attach(), add() of hydrate(). Er gaan geen events uit.
    function destroy() {
        drag.stop();
        eventsMuted = true;
        try {
            for (const teardown of [...teardowns].reverse()) teardown();
            teardowns.clear();
            for (const block of [...objects.values()]) block.remove();
            baselines.clear();
            dockedReturnIndices.clear();
            if (surface) {
                dock?.remove();
                dock = null;
                statusNode?.remove();
                statusNode = null;
                releaseSurface();
                surface.removeAttribute("data-blocks-dock-position");
                surface = null;
            }
            columns = 1;
            minRows = 1;
            rows = 1;
        } finally {
            eventsMuted = false;
            batchQueue = [];
        }
        return api;
    }

    function attach(target) {
        const nextSurface = resolveHost(target);
        if (surface && surface !== nextSurface && objects.size > 0) {
            throw coded(new Error("Verwijder de bestaande blokken voordat blocks.system aan een ander veld wordt gekoppeld."), "BLOCKS_FIELD_IN_USE");
        }
        if (surface && surface !== nextSurface) releaseSurface();
        if (surface !== nextSurface) drag.bind(nextSurface);
        surface = nextSurface;
        ensureStatus();
        applySurfaceState();
        return api;
    }

    function emitChange(detail) {
        publish("blocks:change", {
            type: detail.type,
            id: detail.id ?? null,
            ids: detail.ids ?? (detail.id ? [detail.id] : []),
        });
    }

    function emitResize(detail) {
        publish("blocks:resize", detail);
    }

    // Bundelt alle events van fn tot één blocks:change van het type "batch".
    // De wijzigingen zelf gebeuren meteen; alleen het melden wacht.
    function batch(fn) {
        if (typeof fn !== "function") {
            throw coded(new TypeError("blocks.system.batch(fn) verwacht een functie."), "BLOCKS_INVALID_ARGUMENT");
        }
        batchDepth += 1;
        try {
            return fn(api);
        } finally {
            batchDepth -= 1;
            if (batchDepth === 0 && batchQueue.length > 0) {
                const changes = batchQueue;
                batchQueue = [];
                const ids = [...new Set(changes.flatMap(({ detail }) => detail.ids ?? (detail.id ? [detail.id] : [])))];
                publish("blocks:change", { type: "batch", id: null, ids, changes: Object.freeze(changes) });
            }
        }
    }

    function directObjectElements() {
        if (!surface) return [];
        return Array.from(surface.children).filter((element) => element.matches?.(".blocks-system-object"));
    }

    function ensureDock() {
        if (dock?.parentElement === surface) return dock;
        dock = document.createElement("aside");
        dock.className = "blocks-system-dock";
        dock.setAttribute("aria-label", labels.dockRail);
        surface.insertBefore(dock, surface.firstChild);
        return dock;
    }

    function orderedObjectElements() {
        const ordered = directObjectElements();
        const docked = Array.from(objects.values())
            .filter((block) => block.docked)
            .sort((first, second) => (dockedReturnIndices.get(first.id) ?? ordered.length) - (dockedReturnIndices.get(second.id) ?? ordered.length));
        for (const block of docked) {
            const index = Math.max(0, Math.min(dockedReturnIndices.get(block.id) ?? ordered.length, ordered.length));
            ordered.splice(index, 0, block.element);
        }
        return ordered;
    }

    function exportLayout() {
        return {
            version: LAYOUT_VERSION,
            layout: layoutMode,
            // Het raster waarvoor deze opname gemaakt is; rows is het minimum
            // van setGrid(). Geef het door als restoreLayout(opname, { grid }).
            grid: layoutMode === "free" ? null : { columns, rows: minRows },
            blocks: orderedObjectElements().map((element) => {
                const id = element.getAttribute("data-block-object");
                const layout = objectLayouts.get(id);
                const block = objects.get(id);
                return {
                    id,
                    span: [layout.columns, layout.rows],
                    place: layout.column === null || layout.row === null ? null : [layout.column, layout.row],
                    minimized: block.minimized,
                    docked: block.docked,
                    pinned: block.pinned,
                };
            }),
        };
    }

    // Alles wat kan falen, faalt hier, vóór de eerste wijziging.
    function planRestore(snapshot, options) {
        const normalized = normalizeLayoutSnapshot(snapshot);
        const targetGrid = normalizeRestoreGrid(options);
        if (normalized.layout !== layoutMode) {
            throw coded(new TypeError(`Opgeslagen layout ${normalized.layout} past niet bij systeemlayout ${layoutMode}.`), "BLOCKS_WRONG_LAYOUT");
        }
        if (targetGrid && layoutMode === "free") {
            throw coded(new TypeError("restoreLayout(layout, { grid }) vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
        }
        const gridColumns = targetGrid?.columns ?? columns;
        const gridRows = targetGrid?.rows ?? rows;
        const entries = normalized.entries;
        const knownEntries = entries.filter((entry) => objects.has(entry.id));
        if (layoutMode === "flow-grid" && knownEntries.some((entry) => entry.place !== null)) {
            throw coded(new TypeError("Een flow-grid-layout mag geen vaste blockadressen bevatten."), "BLOCKS_WRONG_LAYOUT");
        }
        const targetLayouts = knownEntries.map((entry) => {
            const current = objectLayouts.get(entry.id);
            return {
                id: entry.id,
                columns: entry.span ? entry.span[0] : current.columns,
                rows: entry.span ? entry.span[1] : current.rows,
                column: entry.place?.[0] ?? null,
                row: entry.place?.[1] ?? null,
            };
        });
        for (const layout of targetLayouts) {
            const lastColumn = layout.column === null ? layout.columns : layout.column + layout.columns - 1;
            if (lastColumn > gridColumns) {
                throw gridTooSmallError(`Opgeslagen layout van ${layout.id} past niet in ${gridColumns} kolommen.`);
            }
        }
        const placedTargets = targetLayouts.filter((layout) => layout.column !== null && layout.row !== null);
        for (let index = 0; index < placedTargets.length; index += 1) {
            for (let otherIndex = index + 1; otherIndex < placedTargets.length; otherIndex += 1) {
                if (layoutsOverlap(placedTargets[index], placedTargets[otherIndex])) {
                    throw coded(new RangeError(`Opgeslagen layouts van ${placedTargets[index].id} en ${placedTargets[otherIndex].id} overlappen.`), "BLOCKS_OVERLAP");
                }
            }
        }

        const savedIds = new Set(knownEntries.map((entry) => entry.id));
        // Alles wat kan falen, faalt vóór de eerste wijziging.
        for (const [id, layout] of objectLayouts) {
            if (savedIds.has(id)) continue;
            if (targetGrid) assertLayoutFits(id, layout, gridColumns, gridRows);
            if (layout.column === null || layout.row === null) continue;
            const overlapping = placedTargets.find((target) => layoutsOverlap(target, layout));
            if (overlapping) throw coded(new RangeError(`Opgeslagen plaats van ${overlapping.id} overlapt ${id}.`), "BLOCKS_OVERLAP");
        }
        const unknownIds = entries.filter((entry) => !objects.has(entry.id)).map((entry) => entry.id);
        const missingIds = Array.from(objects.keys()).filter((id) => !savedIds.has(id));
        return { targetGrid, gridColumns, gridRows, knownEntries, savedIds, unknownIds, missingIds };
    }

    // Zegt zonder iets te wijzigen of restoreLayout() deze opname aanneemt.
    // unknownIds staan in de opname maar niet in het veld en worden
    // overgeslagen; missingIds staan in het veld maar niet in de opname en
    // sluiten achteraan aan.
    function checkLayout(snapshot, options) {
        try {
            const { unknownIds, missingIds } = planRestore(snapshot, options);
            return Object.freeze({ ok: true, code: null, message: null, unknownIds: Object.freeze(unknownIds), missingIds: Object.freeze(missingIds) });
        } catch (error) {
            return Object.freeze({
                ok: false,
                code: error?.code || "BLOCKS_INVALID_ARGUMENT",
                message: String(error?.message || error),
                unknownIds: Object.freeze([]),
                missingIds: Object.freeze([])
            });
        }
    }

    function restoreLayout(snapshot, options) {
        drag.stop();
        const { targetGrid, gridColumns, gridRows, knownEntries, savedIds, unknownIds } = planRestore(snapshot, options);
        if (unknownIds.length > 0) {
            report("BLOCKS_UNKNOWN_BLOCK", `restoreLayout() slaat onbekende block-id's over: ${unknownIds.join(", ")}.`, { ids: unknownIds });
        }
        if (targetGrid) {
            const previous = { columns, rows };
            columns = gridColumns;
            minRows = gridRows;
            applySurfaceState();
            if (columns !== previous.columns && rows === previous.rows) emitChange({ type: "grid" });
        }
        // Dock en pin verplaatsen blocks; beide gaan uit vóór de opgeslagen
        // volgorde wordt gezet en komen daarna in die volgorde terug.
        for (const entry of knownEntries) {
            objects.get(entry.id).docked = false;
            objects.get(entry.id).pinned = false;
        }
        const ordered = [
            ...knownEntries.map((entry) => objects.get(entry.id).element),
            ...directObjectElements().filter((element) => !savedIds.has(element.getAttribute("data-block-object"))),
        ];
        for (const element of ordered) surface.insertBefore(element, null);
        for (const entry of knownEntries) objectLayoutSetters.get(entry.id)?.(null, null);
        if (layoutMode !== "free") {
            for (const entry of knownEntries) {
                if (entry.span) objects.get(entry.id).span(...entry.span);
            }
        }
        for (const entry of knownEntries) {
            const block = objects.get(entry.id);
            if (entry.place) block.place(...entry.place);
            block.minimized = entry.minimized;
        }
        for (const entry of knownEntries) objects.get(entry.id).pinned = entry.pinned;
        for (const entry of knownEntries) objects.get(entry.id).docked = entry.docked;
        syncRows();
        return api;
    }

    function layoutsOverlap(first, second) {
        return first.column < second.column + second.columns &&
            first.column + first.columns > second.column &&
            first.row < second.row + second.rows &&
            first.row + first.rows > second.row;
    }

    function assertLayoutFits(id, layout, gridColumns = columns) {
        const lastColumn = layout.column === null
            ? layout.columns
            : layout.column + layout.columns - 1;
        if (lastColumn > gridColumns) {
            throw gridTooSmallError(`Layout van ${id} past niet in ${gridColumns} kolommen.`);
        }
        if (layout.column === null || layout.row === null) return;
        for (const [otherId, other] of objectLayouts) {
            if (otherId === id || other.column === null || other.row === null) continue;
            if (layoutsOverlap(layout, other)) throw coded(new RangeError(`Plaats van ${id} overlapt ${otherId}.`), "BLOCKS_OVERLAP");
        }
    }

    function setGrid(x, y) {
        drag.stop();
        if (layoutMode === "free") {
            throw coded(new TypeError("blocks.system.setGrid() vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
        }
        const nextColumns = Number(x);
        const nextRows = Number(y);
        if (!Number.isInteger(nextColumns) || nextColumns < 1 ||
            !Number.isInteger(nextRows) || nextRows < 1) {
            throw coded(new TypeError("setGrid(x, y) verwacht positieve gehele aantallen kolommen en rijen."), "BLOCKS_INVALID_ARGUMENT");
        }
        for (const [id, layout] of objectLayouts) assertLayoutFits(id, layout, nextColumns);
        const previous = { columns, rows };
        columns = nextColumns;
        minRows = nextRows;
        applySurfaceState();
        if (columns !== previous.columns && rows === previous.rows) emitChange({ type: "grid" });
        return api;
    }

    function compact() {
        drag.stop();
        if (layoutMode !== "fixed-grid") {
            throw coded(new TypeError("blocks.system.compact() vereist layout: fixed-grid."), "BLOCKS_WRONG_LAYOUT");
        }
        const placed = [];
        const movedIds = [];
        const orderedLayouts = directObjectElements()
            .map((element, index) => {
                const id = element.getAttribute("data-block-object");
                return { id, index, layout: effectiveLayoutOf(id) };
            })
            .filter((item) => item.layout && item.layout.column !== null && item.layout.row !== null)
            .sort((first, second) =>
                first.layout.row - second.layout.row ||
                first.layout.column - second.layout.column ||
                first.index - second.index);
        for (const { id, layout } of orderedLayouts) {
            const originalLayout = { ...layout };
            const nextLayout = { ...layout, row: 1 };
            for (const other of placed) {
                const sharesColumn =
                    originalLayout.column < other.original.column + other.original.columns &&
                    originalLayout.column + originalLayout.columns > other.original.column;
                if (sharesColumn && other.original.row < originalLayout.row) {
                    nextLayout.row = Math.max(nextLayout.row, other.layout.row + other.layout.rows);
                }
            }
            while (placed.some((other) => layoutsOverlap(nextLayout, other.layout))) nextLayout.row += 1;
            placed.push({ original: originalLayout, layout: nextLayout });
            if (nextLayout.row === layout.row) continue;
            objectLayoutSetters.get(id)?.(nextLayout.column, nextLayout.row);
            movedIds.push(id);
        }
        if (movedIds.length > 0) {
            applySurfaceState();
            emitChange({ type: "compact", ids: movedIds });
        }
        return api;
    }

    function fitHeight(ids) {
        if (layoutMode === "free") {
            throw coded(new TypeError("blocks.system.fitHeight() vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
        }
        let selected = null;
        if (ids !== undefined) {
            if (typeof ids === "string" || ids === null || typeof ids[Symbol.iterator] !== "function") {
                throw coded(new TypeError("blocks.system.fitHeight(ids) verwacht een iterable met block-id's."), "BLOCKS_INVALID_ARGUMENT");
            }
            selected = new Set();
            for (const id of ids) {
                if (typeof id !== "string") {
                    throw coded(new TypeError("blocks.system.fitHeight(ids) verwacht alleen block-id's als strings."), "BLOCKS_INVALID_ARGUMENT");
                }
                selected.add(id);
            }
        }
        const measurements = directObjectElements().flatMap((element) => {
            const id = element.getAttribute("data-block-object");
            if (selected && !selected.has(id)) return [];
            return [{ id, ...objects.get(id).fitHeight() }];
        });
        syncRows();
        return measurements;
    }

    function appendContent(container, content) {
        const resolved = typeof content === "function" ? content() : content;
        if (typeof resolved === "string") {
            container.innerHTML = resolved;
            return;
        }
        if (resolved instanceof Node) {
            container.appendChild(resolved);
            return;
        }
        throw coded(new TypeError("blocks.system.add(content) verwacht HTML als string, een DOM-node of een functie die een van beide teruggeeft."), "BLOCKS_INVALID_ARGUMENT");
    }

    function add(content, addOptions = {}) {
        if (Object.hasOwn(addOptions, "resizable")) {
            throw coded(new TypeError("blocks.system.add() options.resizable is verwijderd; gebruik blocks.resizable in flow-grid."), "BLOCKS_RETIRED_OPTION");
        }
        for (const option of Object.keys(addOptions)) {
            if (!ADD_OPTION_NAMES.includes(option)) {
                report("BLOCKS_UNKNOWN_OPTION", `blocks.system.add() kent de optie ${option} niet en slaat ze over.`, { option });
            }
        }
        if (!surface) {
            // Nulinstellingen: zonder attach() krijgt het systeem zelf een veld
            // aan het einde van de pagina, zoals Waves.wave(x) zonder opties al
            // een bruikbare waarde geeft.
            const body = typeof document !== "undefined" ? document.body : null;
            if (!body) throw coded(new Error("Roep eerst blocks.system.attach(target) aan."), "BLOCKS_NO_FIELD");
            const field = document.createElement("div");
            field.className = "blocks-system-field";
            body.appendChild(field);
            attach(field);
        }
        drag.stop();
        let id;
        if (addOptions.id !== undefined) {
            if (typeof addOptions.id !== "string") throw coded(new TypeError(`Ongeldig block-id: ${addOptions.id}`), "BLOCKS_INVALID_ID");
            id = addOptions.id;
        } else {
            do {
                id = `block-${++objectIndex}`;
            } while (objects.has(id));
        }
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw coded(new TypeError(`Ongeldig block-id: ${id}`), "BLOCKS_INVALID_ID");
        if (objects.has(id)) throw coded(new Error(`Block bestaat al: ${id}`), "BLOCKS_DUPLICATE_ID");
        const automaticMenu = normalizeAutomaticMenu(
            addOptions.menu,
            blockDefaults.menu,
            "blocks.system.add() options.menu"
        );
        const block = createBlockController(id, content, addOptions);
        if (automaticMenu) block.menu(addOptions.title ?? "", automaticMenu);
        if (addOptions.span !== undefined) block.span(...normalizeUnitPair(addOptions.span, "blocks.system.add() options.span"));
        if (addOptions.place !== undefined) block.place(...normalizeUnitPair(addOptions.place, "blocks.system.add() options.place"));
        const baseline = objectLayouts.get(id);
        baselines.set(id, Object.freeze({
            id,
            span: [baseline.columns, baseline.rows],
            place: baseline.column === null || baseline.row === null ? null : [baseline.column, baseline.row],
            minimized: block.minimized,
            docked: false,
            pinned: false
        }));
        syncRows();
        emitChange({ type: "add", id });
        return block;
    }

    // De levende blocks zelf; get() en list() geven definities uit de catalogus.
    function block(id) {
        return objects.get(String(id)) || null;
    }

    function blocks() {
        return orderedObjectElements().map((element) => objects.get(element.getAttribute("data-block-object")));
    }

    // Van een element in of op een block naar zijn controller.
    function blockOf(target) {
        let shell = target instanceof Element ? target.closest(".blocks-system-object") : null;
        // Een block van een ander systeem kan in een block van dit systeem
        // zitten; dan zoekt het verder naar buiten.
        while (shell) {
            const found = objects.get(shell.getAttribute("data-block-object") || "");
            if (found && found.element === shell) return found;
            shell = shell.parentElement ? shell.parentElement.closest(".blocks-system-object") : null;
        }
        return null;
    }

    function saveBaseline() {
        // De huidige indeling wordt het nieuwe doel van reset(); blocks die
        // later worden toegevoegd, sluiten achteraan aan.
        baselines.clear();
        for (const entry of exportLayout().blocks) {
            baselines.set(entry.id, Object.freeze({
                id: entry.id,
                span: [...entry.span],
                place: entry.place ? [...entry.place] : null,
                minimized: entry.minimized,
                docked: entry.docked,
                pinned: entry.pinned
            }));
        }
        return api;
    }

    function reset() {
        const entries = [...baselines.values()].filter((entry) => objects.has(entry.id));
        restoreLayout({ version: LAYOUT_VERSION, layout: layoutMode, blocks: entries });
        emitChange({ type: "reset", ids: entries.map((entry) => entry.id) });
        return api;
    }

    function createBlockController(id, content, addOptions) {
        let appearanceValue = resolveAppearance(addOptions.variant ?? variantMode);
        let variantValue = appearanceValue.variant;
        let minimizedValue = Boolean(addOptions.minimized);
        let dockedValue = false;
        let pinnedValue = false;
        let draggableValue = addOptions.draggable === undefined ? true : Boolean(addOptions.draggable);
        const shell = document.createElement("section");
        shell.className = "blocks-system-object";
        shell.setAttribute("data-block-object", id);
        shell.setAttribute("data-block-minimized", String(minimizedValue));
        shell.setAttribute("data-block-docked", "false");
        shell.setAttribute("data-block-pinned", "false");
        const contentNode = document.createElement("div");
        contentNode.className = "blocks-system-content";
        appendContent(contentNode, content);
        shell.appendChild(contentNode);
        surface.appendChild(shell);
        let summaryNode = null;

        // De samenvatting is wat een weggezet block in de rail toont in plaats
        // van zijn titel alleen; zonder samenvatting blijft de titel over.
        function summary(value) {
            assertActive();
            if (value === null || value === undefined) {
                summaryNode?.remove();
                summaryNode = null;
                shell.setAttribute("data-block-summary", "false");
                return block;
            }
            const next = document.createElement("div");
            next.className = "blocks-system-summary";
            try {
                appendContent(next, value);
            } catch {
                throw coded(new TypeError("block.summary(content) verwacht HTML als string, een DOM-node, een functie of null."), "BLOCKS_INVALID_ARGUMENT");
            }
            shell.insertBefore(next, contentNode);
            summaryNode?.remove();
            summaryNode = next;
            shell.setAttribute("data-block-summary", "true");
            return block;
        }

        let menuNode = null;
        let titleNode = null;
        let actionsNode = null;
        let copyNode = null;
        let minimizeNode = null;
        let dockNode = null;
        let pinNode = null;
        let closeNode = null;
        let copyFeedbackTimer = null;
        const resizeHandles = new Map();
        let resizeState = null;
        let resizeFallbackTarget = null;
        let colorValue = "";
        let spanColumns = 1;
        let spanRows = 1;
        let placeColumn = null;
        let placeRow = null;
        let block;

        function syncMenuContrast() {
            const customColor = colorValue || appearanceValue.color;
            if (!customColor) {
                shell.style.removeProperty("--block-menu-color");
                return;
            }
            const fallback = variantValue === "inverse"
                ? "var(--blocks-paper-color)"
                : "var(--blocks-ink-color)";
            shell.style.setProperty("--block-menu-color", resolveReadableMenuColor(shell, customColor) || fallback);
        }

        function syncAppearance() {
            variantValue = appearanceValue.variant;
            shell.setAttribute("data-block-variant", variantValue);
            if (appearanceValue.color === null) {
                shell.removeAttribute("data-block-color");
                shell.style.removeProperty("--block-array-color");
                syncMenuContrast();
                return;
            }
            shell.setAttribute("data-block-color", appearanceValue.color);
            shell.style.setProperty("--block-array-color", appearanceValue.color);
            syncMenuContrast();
        }

        function applyLayout(layout) {
            spanColumns = layout.columns;
            spanRows = layout.rows;
            placeColumn = layout.column;
            placeRow = layout.row;
            objectLayouts.set(id, { ...layout });
            shell.style.setProperty("--block-span-columns", String(spanColumns));
            shell.style.setProperty("--block-span-rows", String(spanRows));
            if (placeColumn === null || placeRow === null) {
                shell.style.removeProperty("--block-column");
                shell.style.removeProperty("--block-row");
            } else {
                shell.style.setProperty("--block-column", String(placeColumn));
                shell.style.setProperty("--block-row", String(placeRow));
            }
            syncRows();
        }

        function syncMinimizedState() {
            shell.setAttribute("data-block-minimized", String(minimizedValue));
            contentNode.setAttribute("aria-hidden", String(minimizedValue || dockedValue));
            if (!minimizeNode) return;
            setMenuIcon(minimizeNode, minimizedValue ? "restore" : "minimize", minimizedValue ? labels.restore : labels.minimize);
            minimizeNode.setAttribute("aria-label", `${titleNode?.textContent || id} ${minimizedValue ? labels.restore : labels.minimize}`);
            minimizeNode.setAttribute("aria-pressed", String(minimizedValue));
        }

        function syncDockedState() {
            shell.setAttribute("data-block-docked", String(dockedValue));
            contentNode.setAttribute("aria-hidden", String(dockedValue || minimizedValue));
            if (!dockNode) return;
            setMenuIcon(dockNode, dockedValue ? "undock" : "dock", dockLabel());
            dockNode.disabled = pinnedValue;
            dockNode.setAttribute("aria-label", `${titleNode?.textContent || id} ${dockLabel()}`);
            dockNode.setAttribute("aria-pressed", String(dockedValue));
        }

        function dockLabel() {
            if (pinnedValue) return labels.pinnedStaysVisible;
            return dockedValue ? labels.undock : labels.dock;
        }

        function setDocked(value = true) {
            assertActive();
            const nextValue = Boolean(value);
            if (dockedValue === nextValue) return;
            // Regel 1: een favoriet blijft altijd zichtbaar.
            if (nextValue && pinnedValue) {
                report("BLOCKS_PINNED_STAYS_VISIBLE", `${id} is een favoriet en gaat niet naar de dock.`, { id });
                return;
            }
            drag.stop();
            stopResize();
            if (nextValue) {
                dockedReturnIndices.set(id, orderedObjectElements().indexOf(shell));
                ensureDock().appendChild(shell);
            } else {
                const ordered = orderedObjectElements();
                const from = ordered.indexOf(shell);
                const reference = from >= 0
                    ? ordered.slice(from + 1).find((element) => element.parentElement === surface) || null
                    : null;
                surface.insertBefore(shell, reference);
                dockedReturnIndices.delete(id);
                if (dock && dock.children.length === 0) {
                    dock.remove();
                    dock = null;
                }
            }
            dockedValue = nextValue;
            if (!dockedValue) {
                releasePlaceWhenTaken(id, { columns: spanColumns, rows: spanRows, column: placeColumn, row: placeRow }, applyLayout);
            }
            syncDockedState();
            syncPinnedState();
            syncMenuInteractionState();
            syncResizeInteractionState();
            syncDockSpace();
            syncRows();
            emitChange({ type: dockedValue ? "dock" : "undock", id });
        }

        function syncPinnedState() {
            shell.setAttribute("data-block-pinned", String(pinnedValue));
            if (!pinNode) return;
            pinNode.disabled = dockedValue;
            setMenuIcon(pinNode, pinnedValue ? "unpin" : "pin", pinnedValue ? labels.unpin : labels.pin);
            pinNode.setAttribute("aria-label", `${titleNode?.textContent || id} ${pinnedValue ? labels.unpin : labels.pin}`);
            pinNode.setAttribute("aria-pressed", String(pinnedValue));
        }

        function setPinned(value = true) {
            assertActive();
            const nextValue = Boolean(value);
            if (pinnedValue === nextValue) return;
            // Regel 2: een weggezet block heeft geen ster; eerst terugzetten.
            if (nextValue && dockedValue) {
                report("BLOCKS_DOCKED_HAS_NO_PIN", `${id} staat in de dock en kan geen favoriet worden.`, { id });
                return;
            }
            drag.stop();
            const ordered = orderedObjectElements();
            const fromOrdered = ordered.indexOf(shell);
            const live = directObjectElements();
            // Een block dat vastgezet wordt, komt achter de al vastgezette
            // blocks; een block dat losgemaakt wordt, valt terug vooraan in de
            // niet-vastgezette groep, niet naar zijn oude plek.
            let lastPinnedIndex = -1;
            for (let index = 0; index < live.length; index += 1) {
                if (live[index] === shell) continue;
                if (live[index].getAttribute("data-block-pinned") === "true") lastPinnedIndex = index;
            }
            const toOrdered = lastPinnedIndex + 1;
            if (nextValue && fromOrdered >= 0) {
                for (const [dockedId, returnIndex] of dockedReturnIndices) {
                    if (returnIndex >= toOrdered && returnIndex < fromOrdered) {
                        dockedReturnIndices.set(dockedId, returnIndex + 1);
                    }
                }
            }
            const referenceNode = live[lastPinnedIndex + 1] || null;
            if (referenceNode !== shell) surface.insertBefore(shell, referenceNode);
            pinnedValue = nextValue;
            syncPinnedState();
            syncDockedState();
            emitChange({ type: pinnedValue ? "pin" : "unpin", id });
        }

        function syncMenuInteractionState() {
            // De titelbalk is de sleepgreep; zonder menu is een block niet sleepbaar.
            const effectiveDraggable = draggableEnabled && draggableValue && !dockedValue && Boolean(menuNode);
            shell.setAttribute("data-block-draggable", String(effectiveDraggable));
            if (!menuNode || !titleNode) return;
            menuNode.removeAttribute("tabindex");
            menuNode.removeAttribute("aria-label");
            titleNode.tabIndex = effectiveDraggable ? 0 : -1;
            if (effectiveDraggable) {
                titleNode.setAttribute("role", "button");
                titleNode.setAttribute("aria-label", `${titleNode.textContent || id} ${labels.move}`);
                titleNode.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowUp ArrowRight ArrowDown");
            } else {
                titleNode.removeAttribute("role");
                titleNode.removeAttribute("aria-label");
                titleNode.removeAttribute("aria-keyshortcuts");
            }
            if (copyNode && copyNode.getAttribute("data-state") === null) {
                copyNode.setAttribute("aria-label", `${titleNode.textContent || id} ${labels.copy}`);
            }
            if (dockNode) dockNode.setAttribute("aria-label", `${titleNode.textContent || id} ${dockLabel()}`);
            if (closeNode) closeNode.setAttribute("aria-label", `${titleNode.textContent || id} ${labels.close}`);
        }

        function resetCopyFeedback() {
            if (copyFeedbackTimer !== null) {
                clearTimeout(copyFeedbackTimer);
                copyFeedbackTimer = null;
            }
            if (!copyNode) return;
            setMenuIcon(copyNode, "copy", labels.copy);
            copyNode.removeAttribute("data-state");
            copyNode.setAttribute("aria-label", `${titleNode?.textContent || id} ${labels.copy}`);
        }

        function showCopyFeedback(state) {
            if (!copyNode) return;
            if (copyFeedbackTimer !== null) clearTimeout(copyFeedbackTimer);
            const copied = state === "copied";
            setMenuIcon(copyNode, state, copied ? labels.copied : labels.copyFailed);
            copyNode.setAttribute("data-state", state);
            copyNode.setAttribute("aria-label", `${titleNode?.textContent || id} ${copied ? labels.copied : labels.copyFailed}`);
            announce(`${titleNode?.textContent || id}: ${copied ? labels.copied : labels.copyFailed}`);
            copyFeedbackTimer = setTimeout(resetCopyFeedback, 1600);
        }

        async function copyBlockContent() {
            try {
                if (!globalThis.navigator?.clipboard?.writeText) {
                    throw new Error("Clipboard API niet beschikbaar.");
                }
                const visibleText = typeof contentNode.innerText === "string"
                    ? contentNode.innerText
                    : contentNode.textContent;
                const readableText = String(visibleText || "")
                    .replace(/\r\n?/g, "\n")
                    .replace(/[ \t]+\n/g, "\n")
                    .replace(/\n{3,}/g, "\n\n")
                    .trim();
                if (!readableText) throw new Error("Geen leesbare blockinhoud.");
                await globalThis.navigator.clipboard.writeText(readableText);
                showCopyFeedback("copied");
            } catch {
                showCopyFeedback("failed");
            }
        }

        function removeResizeFallback() {
            if (!resizeFallbackTarget) return;
            resizeFallbackTarget.removeEventListener("pointermove", moveResize);
            resizeFallbackTarget.removeEventListener("pointerup", finishResize);
            resizeFallbackTarget.removeEventListener("pointercancel", finishResize);
            resizeFallbackTarget = null;
        }

        function stopResize(pointerId, commit = false) {
            if (!resizeState || (pointerId !== undefined && resizeState.pointerId !== pointerId)) return;
            const current = resizeState;
            resizeState = null;
            removeResizeFallback();
            if (!commit && (spanColumns !== current.from.columns || spanRows !== current.from.rows)) {
                applyLayout({ columns: current.from.columns, rows: current.from.rows, column: placeColumn, row: placeRow });
            }
            shell.removeAttribute("data-block-resizing");
            if (current.handle.hasPointerCapture?.(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
            if (commit && (spanColumns !== current.from.columns || spanRows !== current.from.rows)) {
                emitResize({
                    id,
                    input: "pointer",
                    axis: current.axis,
                    from: current.from,
                    to: { columns: spanColumns, rows: spanRows },
                });
            }
        }

        function moveResize(event) {
            if (!resizeState || resizeState.pointerId !== event.pointerId) return;
            event.preventDefault();
            const columnDelta = resizeState.axis === "inline"
                ? Math.round((event.clientX - resizeState.startX) / resizeState.metrics.columnStep)
                : 0;
            const rowDelta = resizeState.axis === "block"
                ? Math.round((event.clientY - resizeState.startY) / resizeState.metrics.rowStep)
                : 0;
            const nextColumns = Math.max(1, Math.min(columns, resizeState.from.columns + columnDelta));
            const nextRows = Math.max(1, Math.min(rows, resizeState.from.rows + rowDelta));
            if (nextColumns === spanColumns && nextRows === spanRows) return;
            applyLayout({ columns: nextColumns, rows: nextRows, column: placeColumn, row: placeRow });
        }

        function finishResize(event) {
            stopResize(event.pointerId, event.type === "pointerup");
        }

        function startResize(event, axis, handle) {
            if (event.button !== 0 || shell.getAttribute("data-block-resizable") !== "true") return;
            drag.stop();
            stopResize();
            resizeState = {
                pointerId: event.pointerId,
                axis,
                handle,
                startX: event.clientX,
                startY: event.clientY,
                metrics: gridMetrics(),
                from: { columns: spanColumns, rows: spanRows },
            };
            shell.setAttribute("data-block-resizing", axis);
            let pointerCaptured = false;
            if (typeof handle.setPointerCapture === "function") {
                try {
                    handle.setPointerCapture(event.pointerId);
                    pointerCaptured = handle.hasPointerCapture?.(event.pointerId) ?? true;
                } catch {
                    pointerCaptured = false;
                }
            }
            if (!pointerCaptured && typeof window === "object") {
                resizeFallbackTarget = window;
                window.addEventListener("pointermove", moveResize);
                window.addEventListener("pointerup", finishResize);
                window.addEventListener("pointercancel", finishResize);
            }
            event.preventDefault();
            event.stopPropagation();
        }

        function resizeWithKeyboard(event, axis) {
            const deltas = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
            };
            const delta = deltas[event.key];
            if (!delta || (axis === "inline" && delta[1] !== 0) || (axis === "block" && delta[0] !== 0)) return;
            const from = { columns: spanColumns, rows: spanRows };
            const nextColumns = Math.max(1, Math.min(columns, spanColumns + delta[0]));
            const nextRows = Math.max(1, Math.min(rows, spanRows + delta[1]));
            if (nextColumns === spanColumns && nextRows === spanRows) return;
            event.preventDefault();
            applyLayout({ columns: nextColumns, rows: nextRows, column: placeColumn, row: placeRow });
            emitResize({ id, input: "keyboard", axis, from, to: { columns: spanColumns, rows: spanRows } });
        }

        function createResizeHandle(axis) {
            const handle = document.createElement("button");
            handle.type = "button";
            handle.className = `blocks-system-resize blocks-system-resize--${axis}`;
            handle.setAttribute("aria-label", `${titleNode?.textContent || addOptions.title || id}: ${labels.resize} ${axis === "inline" ? "← →" : "↑ ↓"}`);
            handle.setAttribute("aria-keyshortcuts", axis === "inline" ? "ArrowLeft ArrowRight" : "ArrowUp ArrowDown");
            handle.addEventListener("pointerdown", (event) => startResize(event, axis, handle));
            handle.addEventListener("pointermove", moveResize);
            handle.addEventListener("pointerup", finishResize);
            handle.addEventListener("pointercancel", finishResize);
            handle.addEventListener("lostpointercapture", finishResize);
            handle.addEventListener("keydown", (event) => resizeWithKeyboard(event, axis));
            shell.appendChild(handle);
            resizeHandles.set(axis, handle);
        }

        function syncResizeInteractionState() {
            const effectiveResizable =
                resizableEnabled &&
                layoutMode === "flow-grid" &&
                !minimizedValue &&
                !dockedValue;
            shell.setAttribute("data-block-resizable", String(effectiveResizable));
            if (effectiveResizable) {
                for (const axis of ["inline", "block"]) {
                    if (!resizeHandles.has(axis)) createResizeHandle(axis);
                }
                for (const [axis, handle] of resizeHandles) {
                    handle.setAttribute("aria-label", `${titleNode?.textContent || addOptions.title || id}: ${labels.resize} ${axis === "inline" ? "← →" : "↑ ↓"}`);
                }
            } else {
                stopResize();
                for (const handle of resizeHandles.values()) handle.remove();
                resizeHandles.clear();
            }
        }

        function assertActive() {
            if (objects.get(id) !== block) throw coded(new Error(`Block is verwijderd: ${id}`), "BLOCKS_REMOVED");
        }

        function describe(describeOptions = {}) {
            assertActive();
            const definition = {
                id,
                adapter: "html",
                label: String(titleNode?.textContent || addOptions.title || id),
                markup: String(contentNode.innerHTML ?? "")
            };
            let url = describeOptions.url === undefined || describeOptions.url === null
                ? null
                : String(describeOptions.url) || null;
            if (url === null && typeof window !== "undefined") {
                const pageUrl = new URL(window.location.href);
                pageUrl.searchParams.delete("component");
                pageUrl.searchParams.delete("block");
                url = pageUrl.href;
            }
            if (url !== null) definition.url = url;
            return definition;
        }

        function setMinimized(value) {
            assertActive();
            const nextValue = Boolean(value);
            if (minimizedValue === nextValue) return;
            minimizedValue = nextValue;
            if (!minimizedValue) {
                releasePlaceWhenTaken(id, { columns: spanColumns, rows: spanRows, column: placeColumn, row: placeRow }, applyLayout);
            }
            syncMinimizedState();
            syncResizeInteractionState();
            syncRows();
            emitChange({ type: minimizedValue ? "minimize" : "restore", id });
        }

        function remove() {
            assertActive();
            drag.stop();
            stopResize();
            if (copyFeedbackTimer !== null) clearTimeout(copyFeedbackTimer);
            // Eerst uit het veld, dan pas de toestand wissen: het weghalen kan
            // synchroon een event geven (blur) waarin een listener de layout leest.
            shell.remove();
            objects.delete(id);
            objectLayouts.delete(id);
            objectLayoutSetters.delete(id);
            menuInteractionSetters.delete(id);
            resizeInteractionSetters.delete(id);
            dockedReturnIndices.delete(id);
            baselines.delete(id);
            if (dock && dock.children.length === 0) {
                dock.remove();
                dock = null;
            }
            syncDockSpace();
            syncRows();
            emitChange({ type: "remove", id });
            return true;
        }

        function span(x, y) {
            assertActive();
            drag.stop();
            if (layoutMode === "free") {
                throw coded(new TypeError("block.span() vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
            }
            const nextColumns = Number(x);
            const nextRows = Number(y);
            if (!Number.isInteger(nextColumns) || nextColumns < 1 ||
                !Number.isInteger(nextRows) || nextRows < 1) {
                throw coded(new TypeError("block.span(x, y) verwacht positieve gehele rastereenheden."), "BLOCKS_INVALID_ARGUMENT");
            }
            const nextLayout = {
                columns: nextColumns,
                rows: nextRows,
                column: placeColumn,
                row: placeRow
            };
            assertLayoutFits(id, nextLayout);
            const changed = nextColumns !== spanColumns || nextRows !== spanRows;
            applyLayout(nextLayout);
            syncResizeInteractionState();
            if (changed) emitChange({ type: "layout", id });
            return block;
        }

        /* Meet de echte inhoud op haar huidige breedte. De tijdelijke vaste
           positie leeft maar binnen deze synchrone meting en wordt nooit
           geschilderd; zo hoeven consumers geen padding, menuhoogte of
           typografie uit de library na te bouwen. */
        function intrinsicHeight() {
            const shellStyle = shell.getAttribute("style");
            const contentStyle = contentNode.getAttribute("style");
            const width = shell.getBoundingClientRect().width;
            try {
                shell.style.position = "fixed";
                shell.style.left = "-100000px";
                shell.style.top = "0";
                shell.style.width = `${width}px`;
                shell.style.height = "max-content";
                shell.style.minHeight = "0";
                shell.style.overflow = "visible";
                shell.style.visibility = "hidden";
                contentNode.style.flex = "none";
                contentNode.style.height = "max-content";
                contentNode.style.minHeight = "0";
                contentNode.style.overflow = "visible";
                return shell.getBoundingClientRect().height;
            } finally {
                if (shellStyle === null) shell.removeAttribute("style");
                else shell.setAttribute("style", shellStyle);
                if (contentStyle === null) contentNode.removeAttribute("style");
                else contentNode.setAttribute("style", contentStyle);
            }
        }

        function fitHeight() {
            assertActive();
            if (layoutMode === "free") {
                throw coded(new TypeError("block.fitHeight() vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
            }
            if (minimizedValue || dockedValue || shell.hidden || surface?.hasAttribute("data-dragging")) {
                return Object.freeze({ columns: spanColumns, rows: spanRows, changed: false });
            }
            const style = getComputedStyle(surface);
            const rowGap = Number.parseFloat(style.rowGap) || 0;
            const rowStep = gridMetrics().rowStep;
            if (!(rowStep > rowGap)) {
                throw coded(new RangeError("block.fitHeight() kan de rijhoogte van het gekoppelde raster niet meten."), "BLOCKS_NOT_MEASURABLE");
            }
            const nextRows = Math.max(1, Math.ceil((intrinsicHeight() + rowGap) / rowStep));
            const changed = nextRows !== spanRows;
            if (changed) {
                const nextLayout = {
                    columns: spanColumns,
                    rows: nextRows,
                    column: placeColumn,
                    row: placeRow
                };
                assertLayoutFits(id, nextLayout);
                applyLayout(nextLayout);
                syncResizeInteractionState();
                emitChange({ type: "layout", id });
            }
            return Object.freeze({ columns: spanColumns, rows: spanRows, changed });
        }

        function place(x, y) {
            assertActive();
            drag.stop();
            if (layoutMode !== "fixed-grid") {
                throw coded(new TypeError("block.place() vereist layout: fixed-grid."), "BLOCKS_WRONG_LAYOUT");
            }
            const nextColumn = Number(x);
            const nextRow = Number(y);
            if (!Number.isInteger(nextColumn) || nextColumn < 1 ||
                !Number.isInteger(nextRow) || nextRow < 1) {
                throw coded(new TypeError("block.place(x, y) verwacht positieve gehele rastercoördinaten."), "BLOCKS_INVALID_ARGUMENT");
            }
            const nextLayout = {
                columns: spanColumns,
                rows: spanRows,
                column: nextColumn,
                row: nextRow
            };
            assertLayoutFits(id, nextLayout);
            const changed = nextColumn !== placeColumn || nextRow !== placeRow;
            applyLayout(nextLayout);
            syncResizeInteractionState();
            if (changed) emitChange({ type: "layout", id });
            return block;
        }

        function menu(name, menuValue = undefined) {
            assertActive();
            // Dezelfde betekenis als add(): true of niets is het overgeërfde
            // standaardmenu, false is een titelbalk zonder knoppen, een object
            // vult de ontbrekende knoppen uit blockDefaults.menu aan.
            const menuOptions = menuValue === false
                ? EMPTY_MENU_OPTIONS
                : normalizeAutomaticMenu(menuValue === undefined ? true : menuValue, blockDefaults.menu, "block.menu() options");
            if (!menuNode) {
                menuNode = document.createElement("header");
                menuNode.className = "blocks-system-menu";
                titleNode = document.createElement("span");
                titleNode.className = "blocks-system-title";
                titleIdCounter += 1;
                titleNode.id = `blocks-system-title-${titleIdCounter}`;
                shell.setAttribute("aria-labelledby", titleNode.id);
                actionsNode = document.createElement("span");
                actionsNode.className = "blocks-system-actions";
                menuNode.appendChild(titleNode);
                menuNode.appendChild(actionsNode);
                shell.insertBefore(menuNode, contentNode);
            }
            titleNode.textContent = String(name || "");
            if (menuOptions.copy && !copyNode) {
                copyNode = document.createElement("button");
                copyNode.type = "button";
                copyNode.className = "blocks-system-copy";
                setMenuIcon(copyNode, "copy", labels.copy);
                copyNode.addEventListener("click", copyBlockContent);
                actionsNode.appendChild(copyNode);
            } else if (!menuOptions.copy && copyNode) {
                resetCopyFeedback();
                copyNode.remove();
                copyNode = null;
            }
            if (menuOptions.minimize && !minimizeNode) {
                minimizeNode = document.createElement("button");
                minimizeNode.type = "button";
                minimizeNode.className = "blocks-system-minimize";
                minimizeNode.addEventListener("click", () => setMinimized(!minimizedValue));
                actionsNode.appendChild(minimizeNode);
            } else if (!menuOptions.minimize && minimizeNode) {
                minimizeNode.remove();
                minimizeNode = null;
            }
            if (menuOptions.pin && !pinNode) {
                pinNode = document.createElement("button");
                pinNode.type = "button";
                pinNode.className = "blocks-system-pin";
                pinNode.addEventListener("click", () => setPinned(!pinnedValue));
                actionsNode.insertBefore(pinNode, dockNode);
            } else if (!menuOptions.pin && pinNode) {
                pinNode.remove();
                pinNode = null;
            }
            if (menuOptions.dock && !dockNode) {
                dockNode = document.createElement("button");
                dockNode.type = "button";
                dockNode.className = "blocks-system-dock-toggle";
                dockNode.addEventListener("click", () => setDocked(!dockedValue));
                actionsNode.appendChild(dockNode);
            } else if (!menuOptions.dock && dockNode) {
                dockNode.remove();
                dockNode = null;
            }
            if (menuOptions.close && !closeNode) {
                closeNode = document.createElement("button");
                closeNode.type = "button";
                closeNode.className = "blocks-system-close";
                setMenuIcon(closeNode, "close", labels.close);
                closeNode.addEventListener("click", remove);
                actionsNode.appendChild(closeNode);
            } else if (!menuOptions.close && closeNode) {
                closeNode.remove();
                closeNode = null;
            }
            syncMinimizedState();
            syncDockedState();
            syncPinnedState();
            syncMenuInteractionState();
            syncResizeInteractionState();
            return block;
        }

        const controller = {
            id,
            element: shell,
            content: contentNode,
            menu,
            span,
            fitHeight,
            place,
            dock: setDocked,
            pin: setPinned,
            summary,
            describe,
            remove
        };
        Object.defineProperty(controller, "title", {
            enumerable: true,
            get: () => String(titleNode?.textContent ?? ""),
            // Wijzigt alleen de tekst; de knoppen blijven zoals ze zijn. Zonder
            // titelbalk komt er een met het standaardmenu, zoals menu(naam).
            set(value) {
                assertActive();
                const nextTitle = String(value ?? "");
                if (!menuNode) {
                    menu(nextTitle);
                } else {
                    if (titleNode.textContent === nextTitle) return;
                    titleNode.textContent = nextTitle;
                    syncMinimizedState();
                    syncDockedState();
                    syncPinnedState();
                    syncMenuInteractionState();
                    syncResizeInteractionState();
                }
                emitChange({ type: "title", id });
            }
        });
        Object.defineProperty(controller, "layout", {
            enumerable: true,
            get: () => Object.freeze({
                span: Object.freeze([spanColumns, spanRows]),
                place: placeColumn === null || placeRow === null ? null : Object.freeze([placeColumn, placeRow])
            })
        });
        Object.defineProperty(controller, "color", {
            enumerable: true,
            get: () => colorValue,
            set(value) {
                assertActive();
                const nextColor = String(value || "");
                if (nextColor === colorValue) return;
                colorValue = nextColor;
                if (colorValue) shell.style.setProperty("--block-color", colorValue);
                else shell.style.removeProperty("--block-color");
                syncMenuContrast();
                emitChange({ type: "color", id });
            }
        });
        Object.defineProperty(controller, "variant", {
            enumerable: true,
            get: () => variantValue,
            set(value) {
                assertActive();
                const previousVariant = variantValue;
                const previousColor = appearanceValue.color;
                appearanceValue = resolveAppearance(value ?? variantMode);
                syncAppearance();
                if (variantValue !== previousVariant || appearanceValue.color !== previousColor) emitChange({ type: "variant", id });
            }
        });
        Object.defineProperty(controller, "minimized", {
            enumerable: true,
            get: () => minimizedValue,
            set: setMinimized
        });
        Object.defineProperty(controller, "docked", {
            enumerable: true,
            get: () => dockedValue,
            set: setDocked
        });
        Object.defineProperty(controller, "pinned", {
            enumerable: true,
            get: () => pinnedValue,
            set: setPinned
        });
        Object.defineProperty(controller, "draggable", {
            enumerable: true,
            get: () => draggableValue,
            set(value) {
                assertActive();
                draggableValue = Boolean(value);
                if (!draggableValue) drag.stop();
                syncMenuInteractionState();
            }
        });
        syncAppearance();
        syncMinimizedState();
        syncDockedState();
        syncPinnedState();
        block = Object.freeze(controller);
        objects.set(id, block);
        shell.setAttribute("data-block-summary", "false");
        if (addOptions.summary !== undefined) summary(addOptions.summary);
        applyLayout({
            columns: spanColumns,
            rows: spanRows,
            column: placeColumn,
            row: placeRow
        });
        objectLayoutSetters.set(id, (column, row) => applyLayout({
            columns: spanColumns,
            rows: spanRows,
            column,
            row
        }));
        menuInteractionSetters.set(id, syncMenuInteractionState);
        resizeInteractionSetters.set(id, syncResizeInteractionState);
        syncMenuInteractionState();
        syncResizeInteractionState();
        return block;
    }

    function resolveAddress(url = undefined, addressOptions = {}) {
        if (typeof window === "undefined" || typeof document === "undefined") return null;
        const locationSource = url ? new URL(url, window.location.href) : window.location;
        const queryKey = addressOptions.queryKey || "block";
        const requested = new URLSearchParams(locationSource.search).get(queryKey);
        const hash = locationSource.hash;
        const raw = requested || (hash.length > 1 ? hash.slice(1) : "");
        if (!raw) return null;

        let id = "";
        try {
            id = decodeURIComponent(raw);
        } catch {
            return null;
        }
        // Een gedockt block komt eerst terug in het raster, anders valt er
        // niets aan te wijzen.
        const directController = objects.get(id);
        const target = directController?.element || document.getElementById(id);
        if (!target) return null;
        const controller = directController || objects.get(target.getAttribute?.("data-block-object") || target.id);
        if (controller?.docked) controller.dock(false);

        if (requested && target.classList?.contains("blocks-system-object")) {
            const duration = Number.isFinite(addressOptions.highlightDuration) ? addressOptions.highlightDuration : 2600;
            target.setAttribute("data-block-addressed", "true");
            const clear = () => target.removeAttribute("data-block-addressed");
            window.setTimeout(clear, duration);
            window.addEventListener("pointerdown", clear, { once: true });
            window.addEventListener("keydown", clear, { once: true });
        }

        const jump = () => target.scrollIntoView?.({ block: "start", behavior: "auto" });
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(jump);
            if (document.readyState !== "complete") {
                window.addEventListener("load", () => requestAnimationFrame(jump), { once: true });
            }
        } else {
            jump();
        }
        return target;
    }

    function resolveElement(target, root) {
        if (target instanceof Element) return target;
        if (typeof target === "string" && target.trim()) return root.querySelector(target);
        return null;
    }

    function bindSearch(inputTarget, searchOptions = {}) {
        if (typeof document === "undefined" || typeof window === "undefined") return false;
        const root = searchOptions.root || document;
        const input = resolveElement(inputTarget, root);
        if (!input || !input.parentElement) {
            report("BLOCKS_SEARCH_NO_INPUT", "blocks.system.bindSearch() doet niets: het zoekveld is niet gevonden.");
            return false;
        }
        if (input.dataset.blocksSearch === "true") return true;

        const tiles = Array.from(root.querySelectorAll(searchOptions.items || "[data-search-item]")).map((element) => ({
            element,
            title: normalizeSearchText(element.dataset.title || element.querySelector("a")?.textContent || ""),
            page: normalizeSearchText(element.dataset.page || ""),
            display: normalizeSearchText(element.querySelector("a")?.textContent || ""),
            text: normalizeSearchText(element.dataset.search || element.textContent)
        }));
        if (tiles.length === 0) {
            report("BLOCKS_SEARCH_NO_ITEMS", "blocks.system.bindSearch() doet niets: er zijn geen items om in te zoeken.");
            return false;
        }
        input.dataset.blocksSearch = "true";

        // Tijdens het zoeken wijken de blocks met items voor de trefferlijst;
        // het block met het zoekveld zelf blijft staan.
        const searchBlock = input.closest(".blocks-system-object");
        const groups = [...new Set(tiles.map(({ element }) => element.closest(".blocks-system-object")))]
            .filter((element) => element && element !== searchBlock);
        const status = resolveElement(searchOptions.status, root);

        const box = input.parentElement;
        box.hidden = false;
        const results = document.createElement("ul");
        results.className = "blocks-system-search-results";
        results.hidden = true;
        box.after(results);

        const filter = () => {
            const query = normalizeSearchText(input.value.trim());
            if (!query) {
                tiles.forEach(({ element }) => { element.hidden = false; });
                groups.forEach((element) => { element.hidden = false; });
                results.hidden = true;
                results.replaceChildren();
                if (status) status.textContent = formatLabel(labels.searchCount, { total: tiles.length });
                return;
            }

            const hits = tiles
                .map((tile) => ({ tile, rank: scoreSearchEntry(tile, query) }))
                .filter(({ rank }) => Number.isFinite(rank))
                .sort((a, b) => a.rank - b.rank || a.tile.display.length - b.tile.display.length);

            groups.forEach((element) => { element.hidden = true; });
            tiles.forEach(({ element }) => { element.hidden = true; });

            results.replaceChildren(...hits.map(({ tile }) => {
                const copy = tile.element.cloneNode(true);
                copy.hidden = false;
                return copy;
            }));
            results.hidden = hits.length === 0;

            if (status) {
                status.textContent = hits.length
                    ? formatLabel(labels.searchHits, { hits: hits.length, total: tiles.length })
                    : formatLabel(labels.searchNone, { query: input.value.trim() });
            }
        };

        input.addEventListener("input", filter);
        const onInputKeydown = (event) => {
            if (event.key === "Escape" && input.value) {
                event.preventDefault();
                input.value = "";
                filter();
                return;
            }
            if (event.key !== "Enter") return;
            const source = results.hidden
                ? tiles.find(({ element }) => !element.hidden)?.element
                : results.firstElementChild;
            const link = source?.querySelector("a[href]");
            if (link) {
                event.preventDefault();
                link.click();
            }
        };
        input.addEventListener("keydown", onInputKeydown);

        const shortcut = searchOptions.shortcut === undefined ? "/" : searchOptions.shortcut;
        const onShortcut = (event) => {
            if (event.key !== shortcut || event.metaKey || event.ctrlKey || event.altKey) return;
            if (event.target === input || event.target?.matches?.("input, textarea, select, [contenteditable]")) return;
            event.preventDefault();
            input.focus();
            input.select?.();
        };
        if (shortcut) document.addEventListener("keydown", onShortcut);
        teardowns.add(() => {
            input.removeEventListener("input", filter);
            input.removeEventListener("keydown", onInputKeydown);
            if (shortcut) document.removeEventListener("keydown", onShortcut);
            tiles.forEach(({ element }) => { element.hidden = false; });
            groups.forEach((element) => { element.hidden = false; });
            results.remove();
            delete input.dataset.blocksSearch;
        });

        filter();

        if (new URLSearchParams(window.location.search).get("focus") === (searchOptions.focus || "search")) {
            input.focus();
        }
        return true;
    }

    function hydrate(target = "[data-content-page]", hydrateOptions = {}) {
        if (typeof document === "undefined") return null;
        if (target && typeof target === "object" && !(target instanceof Element)) {
            hydrateOptions = target;
            target = "[data-content-page]";
        }
        const wrapper = typeof target === "string" ? document.querySelector(target) : target;
        // hydrate() geeft null terug als er niets te doen is; onIssue zegt waarom.
        const skip = (code, message) => {
            report(code, `blocks.system.hydrate() doet niets: ${message}`);
            return null;
        };
        if (!(wrapper instanceof Element)) return skip("BLOCKS_HYDRATE_NO_TARGET", "het doel is geen element op de pagina.");
        if (wrapper.dataset.blocksReady === "true") return skip("BLOCKS_HYDRATE_ALREADY_DONE", "dit doel is al omgezet.");
        const source = wrapper.matches("[data-content-page]")
            ? wrapper
            : wrapper.querySelector(":scope > [data-content-page]");
        if (!source) return skip("BLOCKS_HYDRATE_NO_PAGE", "er is geen [data-content-page] in het doel.");
        if (source.dataset.blocksReady === "true") return skip("BLOCKS_HYDRATE_ALREADY_DONE", "deze pagina is al omgezet.");
        // Wanneer het doel de bron zelf is, draagt de ouder het veld, de voetnoten en de meting.
        const host = wrapper === source ? (source.parentElement || source) : wrapper;
        if (host.dataset?.blocksReady === "true") return skip("BLOCKS_HYDRATE_ALREADY_DONE", "het omliggende element is al omgezet.");
        const nodes = Array.from(source.querySelectorAll(":scope > [data-content-block]"));
        if (nodes.length === 0) return skip("BLOCKS_HYDRATE_NO_BLOCKS", "de pagina heeft geen directe [data-content-block]-kinderen.");
        // De bron zoals ze was, zodat destroy() haar kan terugzetten.
        const originalChildNodes = Array.from(source.childNodes);
        const hiddenHeadings = [];

        const pagePath = typeof window !== "undefined" ? window.location.pathname : "";
        // storage: false bewaart niets; een string is het voorvoegsel van de
        // sleutel, waarachter de paginanaam komt.
        const storagePrefix = hydrateOptions.storage === false
            ? ""
            : String(hydrateOptions.storage ?? "").trim() || "blocks.system:layout";
        const personalLayoutKey = storagePrefix ? `${storagePrefix}:${source.dataset.contentPage || pagePath}` : "";
        const persist = Boolean(personalLayoutKey) && typeof localStorage !== "undefined";
        const footnotes = Array.from(source.querySelectorAll(":scope > [data-content-footnote]"));
        footnotes.forEach((note) => note.remove());

        const field = document.createElement("div");
        field.className = "blocks-system-page";
        field.dataset.page = source.dataset.contentPage || "";
        field.dataset.section = source.dataset.pageSection || "";
        field.dataset.sectionLabel = source.dataset.pageSectionLabel || "";
        const gridModes = Array.isArray(hydrateOptions.breakpoints) && hydrateOptions.breakpoints.length > 0
            ? hydrateOptions.breakpoints
            : DEFAULT_GRID_MODES;
        for (const { name: mode } of gridModes) {
            const key = `${mode[0].toUpperCase()}${mode.slice(1)}`;
            const cols = source.dataset[`grid${key}Columns`];
            const rows = source.dataset[`grid${key}Rows`];
            if (cols !== undefined) field.dataset[`grid${key}Columns`] = cols;
            if (rows !== undefined) field.dataset[`grid${key}Rows`] = rows;
        }
        source.replaceWith(field);
        // Het veld neemt de plaats en dus ook het id van de bron over.
        if (source.id) field.id = source.id;
        attach(field);

        const pageUrl = source.dataset.contentPage || pagePath.split("/").pop() || "index.html";

        const controllers = nodes.map((node) => {
            const id = node.dataset.blockId || node.id || undefined;
            const title = node.dataset.blockTitle;
            const heading = node.querySelector("h2, h3, h4");
            const description = extractBlockDescription(node);
            node.classList.add("blocks-system-page-block");

            const controller = add(node, {
                id,
                title,
                variant: node.dataset.blockVariant || "regular",
                summary: createChipSummaryNode(description),
                menu: {
                    copy: node.hasAttribute("data-block-copy") && node.dataset.blockCopy !== "false"
                }
            });
            controller.element.id = controller.id;
            if (title !== undefined) controller.element.dataset.blockTitle = title;
            if (node.dataset.blockRole) controller.element.dataset.blockRole = node.dataset.blockRole;

            register({
                ...controller.describe({ url: pageUrl }),
                category: field.dataset.section,
                description,
                medium: "html"
            }, { replace: true });

            if (heading) {
                heading.classList.add("blocks-system-heading-hidden");
                hiddenHeadings.push(heading);
            }
            return controller;
        });

        const sourceById = new Map(nodes.map((node, index) => [controllers[index].id, node]));
        const hasViewportLead = typeof hydrateOptions.viewportLead === "function"
            ? hydrateOptions.viewportLead(field, source)
            : Boolean(hydrateOptions.viewportLead);
        const leadIndex = hasViewportLead
            ? nodes.findIndex((node) => node.dataset.blockRole === "lead")
            : -1;
        const directionLeadId = leadIndex >= 0 ? controllers[leadIndex].id : "";
        let directionLeadRows = 0;
        let responsiveLayout = null;
        const effectiveRowHeight = rowHeightState || 128;

        const pageHeightRows = () => {
            const main = host.closest("main");
            const mainStyle = main && typeof getComputedStyle === "function" ? getComputedStyle(main) : null;
            const verticalPadding = mainStyle
                ? (Number.parseFloat(mainStyle.paddingTop) || 0) + (Number.parseFloat(mainStyle.paddingBottom) || 0)
                : 0;
            const gap = typeof getComputedStyle === "function"
                ? (Number.parseFloat(getComputedStyle(field).rowGap) || 0)
                : 0;
            const viewportHeight = typeof window !== "undefined" ? window.innerHeight : effectiveRowHeight;
            const availableHeight = Math.max(effectiveRowHeight, viewportHeight - verticalPadding);
            return Math.max(1, Math.round((availableHeight + gap) / (effectiveRowHeight + gap)));
        };

        const responsiveGrid = (mode) => responsiveLayout?.grid?.[mode] || readSourceGrid(source, mode);
        const responsiveSpan = (id, mode, gridColumns = Infinity, current = null) => {
            const saved = responsiveLayout?.blocks?.[id]?.span?.[mode];
            const sourceNode = sourceById.get(id);
            let span;
            if (saved) span = saved.map((value) => parsePositiveGridUnit(value, `${id}.${mode}`));
            else if (sourceNode) span = readBlockSpan(sourceNode, mode, gridColumns);
            // Een block dat na hydrate() met add() in het veld kwam, heeft geen
            // bronelement: het houdt zijn eigen span, begrensd op het raster.
            else span = [Math.min(current?.[0] ?? 1, gridColumns), current?.[1] ?? 1];
            return id === directionLeadId ? [span[0], directionLeadRows] : span;
        };

        let footer = null;
        if (footnotes.length > 0) {
            footer = document.createElement("footer");
            footer.className = "blocks-system-footnotes";
            footer.append(...footnotes);
            host.append(footer);
        }

        const fixedMediaSelector = hydrateOptions.fixedMediaSelector || "[data-block-fixed-height]";
        let activeMode = "";
        const fitHeightAll = () => {
            const contentHeightIds = controllers
                .filter(({ id, element }) => id !== directionLeadId && (!fixedMediaSelector || !element.querySelector(fixedMediaSelector)))
                .map(({ id }) => id);
            fitHeight(contentHeightIds);
            return exportLayout();
        };

        const layout = (force = false) => {
            const width = field.clientWidth || host.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1080);
            const mode = gridModeForWidth(width, gridModes).name;
            const previousDirectionLeadRows = directionLeadRows;
            directionLeadRows = directionLeadId ? pageHeightRows() : 0;
            if (mode === activeMode && directionLeadRows === previousDirectionLeadRows && !force) {
                fitHeightAll();
                return;
            }
            const grid = responsiveGrid(mode);
            restoreLayout({
                version: 1,
                layout: layoutMode,
                blocks: exportLayout().blocks.map((block) => ({
                    ...block,
                    span: responsiveSpan(block.id, mode, grid.columns, block.span),
                    place: null
                }))
            }, { grid: { columns: grid.columns, rows: 1 } });
            activeMode = mode;
            field.dataset.gridMode = mode;
            fitHeightAll();
        };

        layout();
        saveBaseline();
        if (persist) {
            try {
                const saved = JSON.parse(localStorage.getItem(personalLayoutKey) || "null");
                if (saved?.version === 1) {
                    const dockedSet = new Set(Array.isArray(saved.docked) ? saved.docked : []);
                    const pinnedSet = new Set(Array.isArray(saved.pinned) ? saved.pinned : []);
                    const ids = [...new Set([...(Array.isArray(saved.order) ? saved.order : []), ...controllers.map(({ id }) => id)])];
                    restoreLayout({
                        version: 1,
                        layout: layoutMode,
                        blocks: ids.map((id) => ({ id, docked: dockedSet.has(id), pinned: pinnedSet.has(id) }))
                    });
                    fitHeightAll();
                }
            } catch {
                /* Geblokkeerde of verouderde browseropslag negeren. */
            }
        }

        let frame = 0;
        const scheduleFit = () => {
            if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
            if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(fitHeightAll);
            else fitHeightAll();
        };
        let observer = null;
        let mutations = null;
        if (typeof ResizeObserver === "function") {
            observer = new ResizeObserver(() => {
                if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
                if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(() => layout());
                else layout();
            });
            observer.observe(host);
        }
        if (typeof MutationObserver === "function") {
            mutations = new MutationObserver(scheduleFit);
            mutations.observe(field, {
                childList: true,
                characterData: true,
                subtree: true,
                attributes: true,
                attributeFilter: ["hidden"]
            });
        }
        field.addEventListener("load", fitHeightAll, true);
        field.addEventListener("blocks:content-resize", fitHeightAll);

        let resetButton = null;
        let resetting = false;
        const removeResetButton = () => {
            resetButton?.remove();
            resetButton = null;
        };
        const ensureResetButton = () => {
            if (resetButton) return;
            resetButton = document.createElement("button");
            resetButton.type = "button";
            resetButton.className = "blocks-system-reset";
            resetButton.textContent = labels.reset;
            resetButton.title = labels.resetTitle;
            resetButton.addEventListener("click", () => {
                resetting = true;
                try {
                    if (persist) localStorage.removeItem(personalLayoutKey);
                    reset();
                    layout(true);
                } finally {
                    resetting = false;
                }
                removeResetButton();
            });
            field.after(resetButton);
        };
        const savePersonalPositions = () => {
            if (!persist || resetting) return;
            const snapshot = exportLayout().blocks;
            localStorage.setItem(personalLayoutKey, JSON.stringify({
                version: 1,
                order: snapshot.map((block) => block.id),
                docked: snapshot.filter((block) => block.docked).map((block) => block.id),
                pinned: snapshot.filter((block) => block.pinned).map((block) => block.id)
            }));
            ensureResetButton();
        };
        if (persist) {
            try {
                if (localStorage.getItem(personalLayoutKey)) ensureResetButton();
            } catch {
                /* Geen toegang tot localStorage. */
            }
        }
        const savePersonalChange = (event) => {
            if (["dock", "undock", "pin", "unpin"].includes(event.detail?.type)) savePersonalPositions();
        };
        field.addEventListener("blocks:reorder", savePersonalPositions);
        field.addEventListener("blocks:change", savePersonalChange);
        // destroy() zet de pagina terug zoals ze was. Wat de bezoeker bewaarde
        // in localStorage blijft staan.
        teardowns.add(() => {
            if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
            observer?.disconnect();
            mutations?.disconnect();
            field.removeEventListener("load", fitHeightAll, true);
            field.removeEventListener("blocks:content-resize", fitHeightAll);
            field.removeEventListener("blocks:reorder", savePersonalPositions);
            field.removeEventListener("blocks:change", savePersonalChange);
            removeResetButton();
            footer?.remove();
            const dropClass = (element, name) => {
                element.classList.remove(name);
                if (element.classList.length === 0) element.removeAttribute("class");
            };
            nodes.forEach((node) => dropClass(node, "blocks-system-page-block"));
            hiddenHeadings.forEach((heading) => dropClass(heading, "blocks-system-heading-hidden"));
            source.replaceChildren(...originalChildNodes);
            if (field.parentNode) field.replaceWith(source);
            delete wrapper.dataset.blocksReady;
            delete host.dataset.blocksReady;
            delete source.dataset.blocksReady;
        });

        Object.defineProperty(field, "blocksPage", {
            configurable: false,
            enumerable: false,
            value: Object.freeze({
                blocks: api,
                controllers: Object.freeze([...controllers]),
                currentLayout() {
                    return {
                        mode: activeMode,
                        grid: { columns: api.columns, rows: api.rows },
                        blocks: exportLayout().blocks
                    };
                },
                applyComposition(pageLayout) {
                    responsiveLayout = structuredClone(pageLayout);
                    layout(true);
                },
                fitContent() {
                    layout();
                }
            })
        });

        wrapper.dataset.blocksReady = "true";
        host.dataset.blocksReady = "true";
        field.dataset.blocksReady = "true";
        if (hydrateOptions.address !== false) resolveAddress();
        return field;
    }

    const apiObject = {
        register,
        registerAdapter,
        listAdapters,
        list,
        get,
        block,
        blocks,
        blockOf,
        batch,
        checkLayout,
        destroy,
        attach,
        hydrate,
        setGrid,
        compact,
        fitHeight,
        add,
        exportLayout,
        restoreLayout,
        saveBaseline,
        reset,
        mount,
        unmount,
        remount,
        snippet,
        address,
        resolveAddress,
        bindSearch
    };
    Object.defineProperties(apiObject, {
        columns: {
            enumerable: true,
            get: () => columns
        },
        rows: {
            enumerable: true,
            get: () => rows
        },
        dockPosition: {
            enumerable: true,
            get: () => dockPositionState,
            set(value) {
                dockPositionState = normalizeDockPosition(value);
                applySurfaceState();
            }
        },
        rowHeight: {
            enumerable: true,
            get: () => rowHeightState,
            set(value) {
                const nextValue = normalizeRowHeight(value);
                if (nextValue !== null && layoutMode === "free") {
                    throw coded(new TypeError("blocks.system.rowHeight vereist layout: fixed-grid of flow-grid."), "BLOCKS_WRONG_LAYOUT");
                }
                rowHeightState = nextValue;
                applySurfaceState();
            }
        },
        layout: {
            enumerable: true,
            get: () => layoutMode
        },
        draggable: {
            enumerable: true,
            get: () => draggableEnabled,
            set(value) {
                draggableEnabled = Boolean(value);
                if (!draggableEnabled) drag.stop();
                applySurfaceState();
            }
        },
        resizable: {
            enumerable: true,
            get: () => resizableEnabled,
            set(value) {
                const nextValue = Boolean(value);
                if (nextValue && layoutMode !== "flow-grid") {
                    throw coded(new TypeError("blocks.system.resizable kan alleen true zijn bij layout: flow-grid."), "BLOCKS_WRONG_LAYOUT");
                }
                resizableEnabled = nextValue;
                applySurfaceState();
            }
        },
        font: {
            enumerable: true,
            get: () => fontState,
            set(value) {
                fontState = normalizeFont(value);
                applyFontState();
            }
        },
        variant: {
            enumerable: true,
            get: () => variantMode,
            set(value) {
                variantMode = normalizeVariant(value);
            }
        },
        variants: {
            enumerable: true,
            get: () => BUILT_IN_VARIANTS
        },
        colorArray: {
            enumerable: true,
            get: () => colorArrayState,
            set(value) {
                const nextColors = normalizeColorArray(value);
                assertColorVariationHasColors(nextColors, colorVariationState);
                colorArrayState = nextColors;
            }
        },
        colorVariation: {
            enumerable: true,
            get: () => colorVariationState,
            set(value) {
                const nextVariation = normalizeVariation(value, "colorVariation", 0);
                assertColorVariationHasColors(colorArrayState, nextVariation);
                colorVariationState = nextVariation;
            }
        },
        inversionVariation: {
            enumerable: true,
            get: () => inversionVariationState,
            set(value) {
                inversionVariationState = normalizeVariation(value, "inversionVariation", DEFAULT_INVERSION_VARIATION);
            }
        },
        labels: {
            enumerable: true,
            get: () => labels
        },
        field: {
            enumerable: true,
            get: () => surface
        }
    });
    api = Object.freeze(apiObject);

    (options.blocks || []).forEach((block) => register(block));
    return api;
}

export const system = createBlocksSystem();

/** Eén aanroep, meteen een standaardblock in het gedeelde systeem. */
export function startBlock(content, options) {
    return system.add(content, options);
}

if (typeof window !== "undefined") {
    window.blocks = window.blocks && typeof window.blocks === "object" ? window.blocks : {};
    window.blocks.system = system;
    window.blocks.startBlock = startBlock;
}
