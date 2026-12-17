# blocks.system

**[Home](https://seb-prjcts-be.github.io/blocks.system/)** ·
**[Manual](https://seb-prjcts-be.github.io/blocks.system/docs/)** ·
**[API](https://seb-prjcts-be.github.io/blocks.system/docs/api.html)**

`blocks.system` is a dependency-free ESM browser core for individually
addressable HTML, SVG, canvas, custom elements and adapter-driven content.

## Start

```html
<link rel="stylesheet" href="./blocks.system.css">
<div id="blocks-field"></div>

<script type="module">
  import { createBlocksSystem } from "./blocks.system.mjs";

  const blocks = createBlocksSystem({
    layout: "fixed-grid",
    colorArray: ["cyan", "magenta", "yellow"],
    colorVariation: 0.2,
    inversionVariation: 0.5
  });

  blocks.attach("#blocks-field");
  blocks.setGrid(4, 2);

  const blockHello = blocks.add("<p>hello</p>", {
    id: "block-hello",
    title: "hello"
  });
  blockHello.span(2, 1);
  blockHello.place(1, 1);
</script>
```

Naming is deliberate: `blocks` is the configured system; every returned
controller starts with `block`. For zero-config use, the module also exports the
shared `system` and exposes it as `window.blocks.system`, plus `startBlock()`:

```js
import { startBlock } from "./blocks.system.mjs";

const blockHello = startBlock("<p>hello</p>", { title: "hello" });
```

Without `attach()` a system creates its own field at the end of the body, a
block starts `regular` (pass `variant: "random"` for a chance draw) and a short
block in the free layout keeps a minimum width (`--blocks-block-min-width`,
180px). In a grid layout `span` and `place` can travel with `add()`:
`blocks.add(content, { span: [2, 1], place: [1, 1] })`.

`colorVariation` applies only to new blocks whose variant resolves from
`random`: `0.2` gives the CSS colours in `colorArray` twenty percent of the range.
`inversionVariation: 0.5` makes half of the remaining monochrome blocks
`inverse`; the other half stays `regular`. The defaults are `0` for colour and
`1 / 3` for inversion, preserving the earlier monochrome distribution.
Explicit block variants always win, and existing blocks never recolour.

`colorArray` belongs entirely to the consumer. It accepts CSS colour strings
such as names, hex values, `rgb()` or `var()` and defaults to `[]`; therefore a
positive `colorVariation` requires you to supply at least one colour. The CMY
array above is only this example's choice. The library owns no RGB/CMY palette.

## Middle

`blocks.add(content)` accepts trusted HTML, an element object or a factory returning
either form. Never pass untrusted text as HTML; create an element and set
`textContent`.

One `block…` controller owns one object's menu, span, position, variant,
minimized state and removal:

```js
const blockCanvas = blocks.add(document.createElement("canvas"), {
  id: "block-canvas",
  title: "canvas"
});
blockCanvas.span(2, 1);
blockCanvas.place(3, 1);
blockCanvas.variant = "inverse";
blockCanvas.minimized = false;
blockCanvas.color = "#222";
blockCanvas.remove();
```

### Automatic flow and personal layout

Use `layout: "flow-grid"` when blocks need a starting size but no fixed address.
The browser then lays them out in DOM order without dense backfilling. Add them
in the wanted initial order—sorting by title remains an application decision:

```js
const blocks = createBlocksSystem({
  layout: "flow-grid",
  resizable: true,
  variant: "regular"
});

blocks.attach("#blocks-field").setGrid(4, 6);

const collator = new Intl.Collator(document.documentElement.lang, {
  numeric: true,
  sensitivity: "base"
});

for (const item of [...items].sort((a, b) => collator.compare(a.title, b.title))) {
  blocks.add(item.content, { id: item.id, title: item.title }).span(...item.span);
}
```

In this mode, dragging changes order. Dragging the thin right or bottom edge
changes the span in whole grid units; the same controls work with arrow keys
when focused. Minimizing keeps the titlebar and releases the block's extra rows,
so later blocks move up automatically.

`exportLayout()` returns only layout state (`version: 1`, the selected mode, ids,
order, spans, fixed positions where applicable and minimized, docked and pinned
state), never block content. That makes `localStorage`
the simple fit for a personal layout on one browser. Keep role defaults in the
application, then restore the local override with a role-specific key:

```js
const role = document.body.dataset.role || "student";
const storageKey = `blocks.system:dashboard:${role}`;

try {
  const storedLayout = localStorage.getItem(storageKey);
  if (storedLayout) blocks.restoreLayout(JSON.parse(storedLayout));
} catch (error) {
  console.warn("Stored block layout was ignored.", error);
}

function saveLayout() {
  localStorage.setItem(storageKey, JSON.stringify(blocks.exportLayout()));
}

for (const eventName of ["blocks:reorder", "blocks:resize", "blocks:change"]) {
  blocks.field.addEventListener(eventName, saveLayout);
}
```

`reset()` returns every block to its baseline. By default that is the state at
`add()`, which is too early for an application that sets spans and order
afterwards. Call `saveBaseline()` once the editorial layout is complete and
before the personal override is restored; `reset()` then returns to that
layout, and blocks added later join at the end:

```js
applyEditorialLayout();
blocks.saveBaseline();
if (storedLayout) blocks.restoreLayout(JSON.parse(storedLayout));
resetButton.addEventListener("click", () => {
  localStorage.removeItem(storageKey);
  blocks.reset();
});
```

`localStorage` is browser/profile-specific, not an account database. Use a
server store such as SQLite only when layouts or content must follow authenticated
people across devices or be shared and administered centrally. The core stays
storage-agnostic in both cases.

A responsive page often uses a different grid and different spans per
breakpoint. Pass the target grid to `restoreLayout(layout, { grid })` so the
spans and the grid switch in one step; restoring spans first, or resizing the
grid first, would reject whichever set does not fit the other grid. Entries in
`restoreLayout()` may also omit `span` and `place` (for example `{ id, docked,
pinned }`) when a page stores only visitor order and dock or pin state while
keeping the current breakpoint spans. When the target grid has too few columns
or a saved place overlaps a fixed block, nothing changes.

```js
blocks.restoreLayout(compactLayout, { grid: { columns: 4, rows: 24 } });
```

`setGrid(columns, rows)` fixes the columns and sets the minimum rows. The rows
themselves follow the content: spans, places, drops, minimizing, docking and
`hidden` grow and shrink them, and `blocks.rows` always reports the current
count. Only a block wider than the grid is refused, with a `RangeError` whose
`error.code === "BLOCKS_GRID_TOO_SMALL"`.

By default every row shares the field height (`1fr`), so the page owns the
height. Pass `rowHeight: 128` (pixels) to let the library own it instead: rows
become fixed tracks and the field grows and shrinks with its rows.

### Declarative page hydration, address jumps and search

When a page already carries its blocks in HTML, `blocks.hydrate(target?, options?)`
turns them into a field in place. `target` is a `[data-content-page]` element or
its parent; without it, the first `[data-content-page]` on the page is used.
Every direct `[data-content-block]` child becomes one block.

```html
<section id="page" data-content-page="contact.html"
         data-grid-wide-columns="12" data-grid-wide-rows="4">
  <article data-content-block data-block-id="contact" data-block-title="Contact"
           data-block-span-wide="6 2" data-block-copy>
    <h2>Contact</h2>
    <p><a href="mailto:info@example.test">info@example.test</a></p>
  </article>
  <footer data-content-footnote><p>Updated in October.</p></footer>
</section>
```

```js
const field = blocks.hydrate("#page");
```

Without options, `hydrate()` does the following:

- It reads the grid and the spans per width mode (`wide` from 1080px, `medium`
  from 680px, `compact` below that) and fits each block to its content.
- The field takes over the source's `id`, so `#page` now names the field. It
  carries the class `blocks-system-page`.
- Each block's first heading gets `blocks-system-heading-hidden`, because the
  title already sits in the titlebar. The class is a hook: hide it visually in
  your own CSS.
- A block with `data-block-copy` gets a copy button.
- `[data-content-footnote]` moves into `footer.blocks-system-footnotes` after
  the field.
- The visitor's order, docked and pinned blocks are kept in `localStorage`
  under `blocks.system:layout:` plus the page name. While something is stored,
  a `button.blocks-system-reset` puts the page back.
- It calls `resolveAddress()`.

Five options change that: `storage` (another key prefix, or `false` to store
nothing), `breakpoints`, `fixedMediaSelector`, `viewportLead` and
`address: false`. The returned field carries `field.blocksPage`
(`{ blocks, controllers, currentLayout(), applyComposition(pageLayout), fitContent() }`);
loop over `controllers` when a site wants to add its own classes or colours.

`blocks.resolveAddress(url?, options?)` reads `?block=` or `#id` from `url`, or
from the current location. A docked block comes back into the grid first. The
page scrolls to the block, and with `?block=` it gets
`data-block-addressed="true"` for `highlightDuration` milliseconds (2600), or
until the next click or key.

`blocks.list({ query, adapter, medium, category })` ignores accents in a query
(`é` finds `e`) and ranks the matches: the title first, then the rest of the
definition. A query of several words finds definitions that contain every word.
`blocks.bindSearch(input, options?)` connects that ranking to a search field on
the page:

```html
<div hidden>
  <input id="search" type="search">
  <p id="search-status"></p>
</div>
<ul>
  <li data-search-item data-search="opening hours"><a href="contact.html">Contact</a></li>
</ul>
```

```js
blocks.bindSearch("#search", { status: "#search-status" });
```

Items are `[data-search-item]` elements. Each one is found by `data-title` (or
its first link), `data-page` and `data-search` (or its text). If the field's
wrapper is hidden, for pages without JavaScript, `bindSearch()` shows it. While
you type, a `ul.blocks-system-search-results` after that wrapper lists the hits,
best first, and the blocks that hold items step aside. `Enter` opens the first
hit, `Escape` clears the field, and `/` or `?focus=search` puts the cursor in
it. The options are `items`, `status`, `root`, `shortcut` (`false` turns `/`
off) and `focus`. The status texts come from `labels`.

### Optional content storage

The separate `blocks.system/storage` entry point keeps content out of the block
core while giving local JSON and HTTP backends one contract. `load(keys)`
returns documents with an opaque revision; `commit()` writes documents and new
assets against that revision. A stale revision throws
`BlocksStorageConflictError` instead of overwriting newer editorial work.

```js
import { createJsonStorage } from "blocks.system/storage";

const directory = await showDirectoryPicker({ mode: "readwrite" });
const storage = createJsonStorage({
  directory,
  documents: {
    page: "content/pages/contact.json",
    composition: "content/composition.json"
  }
});

const snapshot = await storage.load(["page", "composition"]);
await storage.commit({
  revision: snapshot.revision,
  documents: snapshot.documents,
  assets: [{ path: "images/editor/photo.jpg", file }]
});
```

`createHttpStorage({ endpoint })` exposes the same browser contract using JSON
for reads and multipart for documents plus files. A server can implement it
transactionally with PHP and SQLite; authentication, authorization, schema
validation and document meaning remain application concerns.
`createBlocksStorage(adapter)` supports additional backends.
Every error the storage module raises itself carries a stable `error.code`:
`BLOCKS_STORAGE_INVALID_ARGUMENT`, `BLOCKS_STORAGE_UNKNOWN_DOCUMENT`,
`BLOCKS_STORAGE_MISSING_DOCUMENT`, `BLOCKS_STORAGE_ASSET_EXISTS`, `BLOCKS_STORAGE_CONFLICT` or
`BLOCKS_STORAGE_HTTP` (with `error.status`). Errors from the file system,
`fetch` or `JSON.parse` pass through unchanged.
A configured JSON document whose file does not exist yet throws
`BLOCKS_STORAGE_MISSING_DOCUMENT` on `load()`. Pass
`createJsonStorage({ ..., missing: "null" })` to read it as `null` instead;
the first `commit()` then creates the file.

The built-in variants are `regular` and `inverse`; inverse exchanges paper and
ink across the content surface. A colour selected from your array uses one
generic `color` state and fills only the titlebar, while the block paper and
rendered content stay neutral. The menu automatically uses whichever system
neutral—ink or paper—has the stronger contrast against the chosen colour.
Every block keeps the same thin black boundary and gains the same stronger
black frame on hover or keyboard focus. Other explicit variant names remain
available as hooks for your own CSS, but the library does not style them as
named colours.

## End

Use an adapter only when content needs a mount lifecycle, cleanup or a reusable
definition. The core never learns renderer-specific behaviour.

A built-in `html` adapter mounts and snippets definitions that carry trusted
`markup` — the same trust boundary as `add(content)`. A definition may also
carry the `url` of the page it lives on; `address(id)` then deep-links to that
page instead of the shared `catalogUrl`. A live `add()` block serializes into
such a definition with `block.describe({ url })`, so another page can register
it (for example via `createBlocksSystem({ blocks })`) and show the real content
instead of a paraphrase. Register only definitions from sources you trust:
a definition's `markup` is injected as HTML wherever it mounts, so never
register stored or user-supplied definitions unchecked.

```js
blocks.registerAdapter("block-note", {
  mount({ host, settings }) {
    const blockNoteObject = document.createElement("p");
    blockNoteObject.textContent = settings.text;
    host.appendChild(blockNoteObject);
    return blockNoteObject;
  }
});

blocks.register({
  id: "block-welcome",
  label: "welcome",
  adapter: "block-note",
  medium: "html",
  defaults: { text: "hello" }
});
```

### Live blocks, checks and cleanup

`get()` and `list()` return catalog definitions. The blocks that are on the
page come from `block()`, `blocks()` and `blockOf()`:

```js
const blockNotes = blocks.block("notes");            // the live block, or null
blocks.blocks().forEach((block) => console.log(block.id, block.title, block.layout));
blocks.blockOf(event.target)?.dock();                // from any element inside a block

blockNotes.title = "Notes, revised";                 // changes the text, keeps the buttons

const saved = blocks.exportLayout();                 // carries the grid it was made for
const check = blocks.checkLayout(saved, { grid: saved.grid });
if (check.ok) blocks.restoreLayout(saved, { grid: saved.grid });

blocks.batch(() => {                                 // one blocks:change of type "batch"
  blockNotes.span(2, 2);
  blockNotes.minimized = false;
});

blocks.destroy();                                    // blocks, field, hydrate() and bindSearch() undone
```

- `block.layout` reads the current `{ span, place }` of one block.
- `checkLayout()` changes nothing. It says whether `restoreLayout()` would
  accept the snapshot, which `unknownIds` it would skip and which
  `missingIds` it would append.
- `batch(fn)` applies every change at once and holds back only the events. One
  `blocks:change` follows, with `ids` and the held events in `changes`.
- `destroy()` removes every block, releases the field and stops the observers
  and listeners of `hydrate()` and `bindSearch()`. A hydrated page gets its
  original HTML back. No events go out, and the same system can start again.

Every error blocks.system throws carries a stable `error.code`, such as
`BLOCKS_GRID_TOO_SMALL`, `BLOCKS_OVERLAP` or `BLOCKS_DUPLICATE_ID`. The
message may change, the code does not. Some things are refused without an
error: an unknown `add()` option, `dock()` on a pinned block, a `hydrate()`
that finds nothing. Pass `onIssue` to hear about them:

```js
const blocks = createBlocksSystem({ onIssue: console.warn });
```

The module also exports `version`.

## API map

- Creation: `createBlocksSystem({ catalogUrl, random, onIssue, layout, draggable, resizable, rowHeight, dockPosition, font, labels, variant, colorArray, colorVariation, inversionVariation, blockDefaults, blocks })`; `startBlock(content, options?)` on the shared system.
- Shared system: `attach`, `hydrate`, `setGrid`, `compact`, `fitHeight`, `saveBaseline`, `reset`, `exportLayout`, `restoreLayout`, `checkLayout`, `batch`, `destroy`, `block`, `blocks`, `blockOf`, `columns`, `rows`, `rowHeight`, `dockPosition`, `layout`, `draggable`, `resizable`, `font`, `labels`, `variant`,
  `variants`, `colorArray`, `colorVariation`, `inversionVariation`, `add`.
- Definitions: `register`, `registerAdapter`, `list`, `get`, `listAdapters`, `bindSearch`.
- Lifecycle: `mount`, `unmount`, `remount`, `snippet`, `address`, `resolveAddress`.
- One block: `title`, `layout`, `menu`, `docked`, `dock`, `pinned`, `pin`, `minimized`, `draggable`, `span`, `fitHeight`, `place`, `summary`, `describe`, `variant`, `color`, `remove`.

Accessible menu labels follow the document language (`nl` or English) and can
be overridden with `createBlocksSystem({ labels: { move, moved, resize, minimize, dock, dockRail, undock,
pin, unpin, pinnedStaysVisible, restore, close, copy, copied, copyFailed, reset, resetTitle,
searchCount, searchHits, searchNone } })`. The search labels fill in `{total}`, `{hits}` and
`{query}`.
Each block takes its accessible name from its titlebar (`aria-labelledby`), and
the dock rail has its own name (`dockRail`). One hidden live region per system
(`.blocks-system-status`, `role="status"`) reads aloud where a keyboard move
landed (`moved` fills in `{title}`, `{position}` and `{total}`) and whether
copying worked. Enter or Space on a draggable title reads where the block
stands and how to move it; nothing moves. A locked layout removes menu headers from the keyboard tab order; their action buttons remain available.

Every new block starts with one reversible close action. It moves the block to
a compact dock rail (`dockPosition: "top"` or `"bottom"`), shows its titlebar
and optional `block.summary(html)` there and leaves no grid footprint;
`block.dock(false)` restores its previous position, or flows to the next free
cell when that place was taken meanwhile. Set `menu.pin: true` or call
`block.pin()` to mark a block as a favorite (`★`/`☆`): in `flow-grid` pinned
blocks stay at the front of the grid, cannot be docked while pinned, and shift
docked blocks' logical return positions when another block is pinned ahead of
them. `title` is optional:
when omitted, the titlebar has no visible text while the block `id` remains the
accessible fallback name for its controls. Use `menu: false` to remove the whole
titlebar, or `blockDefaults.menu` and a local `menu` object for exceptions.
Destructive removal remains explicit through `remove()` or `menu.close: true`;
in-place minimizing is opt-in through `menu.minimize: true`.
Set `menu.copy: true` to add an opt-in button that copies the block's decoded,
visible text and briefly confirms success or failure in the button.

Dragging by a block's menu bar is enabled by default. During pointer dragging,
a magnetic preview marks the block's landing position while the other blocks
stay still. In `fixed-grid`, a free cell stays dashed; an occupied downward
target becomes solid with a `↓`, and the colliding blocks keep their columns
while settling downward together on drop. In `flow-grid`, dragging changes DOM
order and blocks never gain fixed addresses. Focus the same header and use the arrow keys for the
same grid movement without a pointer. The surface emits `blocks:reorder` after
pointer and keyboard moves with one stable detail shape: `id`, `input`, `mode`,
`key`, indices, grid positions and direction. Set `blocks.draggable = false` to
lock the whole layout, or `block.draggable = false` to lock one block.

Use `blocks.compact()` only when you explicitly want gap filling in
`fixed-grid`. It keeps each
placed block in its column and preserves the vertical order of blocks whose
columns overlap; it does not shrink the configured grid. `block.minimized`
remains collapse-in-place there. In `flow-grid` it keeps one titlebar row
and lets later blocks reflow upward.
Removing a placed block never changes another fixed address; the gap remains
intentional until the application calls `compact()`. Removing a flow-grid block
reflows naturally because DOM order is the layout.
The field emits `blocks:change` for `add`, `compact`, `dock`, `undock`, `pin`,
`unpin`, `minimize`, `restore`, `remove` and `reset`, plus `layout` when one
block's span, place or measured height changes, `grid` when the columns or
rows change, `title` when a titlebar text changes, `color` and `variant` when
`block.color` or `block.variant` really changes, and `batch` after
`blocks.batch(fn)`. Together they cover everything `exportLayout()` records.
Use `block.fitHeight()` after content changes to measure its real rendered
height at the current width and apply the smallest whole-row span. While a
block is actively being dragged (`[data-dragging]`), `block.fitHeight()`
returns early without interrupting the drag or measuring the preview. Use
`blocks.fitHeight()` to fit all live blocks, or pass an iterable of live block
IDs to `blocks.fitHeight(ids)` in a mixed composition. The consumer remains
responsible for repacking or resizing the total grid afterwards. Measure only
content-driven blocks: media that deliberately fills an application-owned span
must keep that span instead of being included in the selected measurement.
The native `hidden` attribute on a block's element removes it from the grid;
measuring, keyboard moves and pointer drops leave its span, place and relative
DOM slot untouched until it returns.
Trackpad and wheel input over ordinary block content continues scrolling the
page; only genuinely overflowing inner content scrolls locally first.
The measured mechanics and boundaries are recorded in
[`docs/DRAG-BEHAVIOR.md`](docs/DRAG-BEHAVIOR.md).

See the [API reference](https://seb-prjcts-be.github.io/blocks.system/docs/api.html)
for arguments and return values. Public installation snippets are pinned to
immutable `v0.7.0`, the same source identified by the released documentation.

## Verified status

As checked on 2026-12-17, release `v0.7.0` implements the documented public
surface: one immutable layout model, content-driven rows with an optional
`rowHeight`, zero-config `startBlock()`, fixed- and flow-grid movement,
flow-grid resizing, atomic layout persistence, minimization that releases rows,
favorites that stay in front, a dock rail above or below the grid with its own
space and an optional summary per chip, `reset()` with a `saveBaseline()`
target, `compact()`, adapters, `hydrate()` for existing markup,
`resolveAddress()` and `bindSearch()`, lookups such as `block(id)`,
`checkLayout()`, `batch()`, `destroy()`, error codes with `onIssue`,
events, TypeScript declarations, the homepage, manual and reference. The first
real consumer, the Lucas Gent site, runs on it without grid workarounds.

The following checks passed locally:

- Minified ESM, runtime contracts, TypeScript, docs/API contracts, presentation,
  generated fallback and package contents.
- Apache/XAMPP: home, manual, reference and the flow-grid proof each returned
  HTTP 200.
- Targeted browser checks covered fixed-grid documentation and flow-grid order,
  resize, minimize and layout restore.

`v0.7.0` is the latest immutable public release; its additions and migration
steps are recorded in [`docs/releases/v0.7.0.md`](docs/releases/v0.7.0.md).
The `v0.6.1` addition is recorded in [`docs/releases/v0.6.1.md`](docs/releases/v0.6.1.md).
The `v0.6.0` additions are recorded in [`docs/releases/v0.6.0.md`](docs/releases/v0.6.0.md).
The `v0.5.0` breaking changes and migration steps are recorded in
[`docs/releases/v0.5.0.md`](docs/releases/v0.5.0.md). The `v0.4.2`
release-boundary correction
is recorded in [`docs/releases/v0.4.2.md`](docs/releases/v0.4.2.md); the
documentation fixes are recorded in
[`docs/releases/v0.4.1.md`](docs/releases/v0.4.1.md), while the preceding
breaking changes and migration notes remain in
[`docs/releases/v0.4.0.md`](docs/releases/v0.4.0.md).
The `v0.4.0` line replaced `snap` plus `placement` with one immutable `layout`:
`free`, `fixed-grid` or `flow-grid`. Retired options fail early with their exact
replacement instead of creating a hybrid layout.

## Develop

```powershell
npm install
npm run check
```

`npm run check` rebuilds the minified module, then checks the API,
docs, local links and the real showcase layout in headless Chrome.
Set `CHROME_PATH` when Chrome or Edge is not installed in a standard location.

MIT License. Developed by Sebastien Vanblaere.
