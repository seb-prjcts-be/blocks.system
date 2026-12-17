# blocks.system functieoverzicht

Dit is de volledige publieke API zoals `blocks.system.d.ts` en
`blocks.storage.d.ts` ze beschrijven. De exacte argumenten, foutcodes en
CSS-haken staan in de [reference](api.html). Wat er in elke versie bijkwam,
staat in [`releases/`](releases/); de recentste is
[`releases/v0.7.0.md`](releases/v0.7.0.md).

## Module-exports (`blocks.system.mjs`)

| Export | Doet |
|---|---|
| `createBlocksSystem(options?)` | Maakt een geconfigureerd systeem: layout, grid-gedrag, kleuren, labels, adapters en definities. |
| `system` | Het gedeelde zero-config systeem, ook bereikbaar als `window.blocks.system`. |
| `startBlock(content, options?)` | Voegt één block toe aan het gedeelde systeem; maakt zelf een veld als er geen is. |
| `version` | De versie van deze bron, gelijk aan `package.json`. |

## Systeem (`BlocksSystem`)

### Veld en grid

| Functie | Doet |
|---|---|
| `attach(target)` | Koppelt het systeem aan een bestaand element. |
| `setGrid(columns, minRows)` | Legt kolommen vast en zet het minimum aantal rijen; rijen groeien mee met inhoud. |
| `compact()` | Vult verticale gaten in fixed-grid; in een andere layout gooit het een `TypeError`. |
| `fitHeight(ids?)` | Past de rijspan van alle of de gegeven blocks aan aan hun gerenderde hoogte. |
| `add(content, options?)` | Maakt een block uit HTML, een element of een factory en geeft de controller terug. |
| `destroy()` | Verwijdert alle blocks, laat het veld los en maakt `hydrate()` en `bindSearch()` ongedaan. Het systeem kan daarna opnieuw beginnen. |

### Levende blocks opvragen

| Functie | Doet |
|---|---|
| `block(id)` | Het levende block met dit id, of `null`. |
| `blocks()` | Alle levende blocks in hun huidige volgorde. |
| `blockOf(element)` | Het levende block waar dit element in zit, of `null`. |
| `batch(fn)` | Voert `fn` uit en meldt alles wat het wijzigt als één `blocks:change` van het type `batch`. |

### Layout bewaren en herstellen

| Functie | Doet |
|---|---|
| `exportLayout()` | Geeft inhoudsvrije layoutstaat terug: raster, volgorde, spans, plaatsen, minimized, docked, pinned. |
| `checkLayout(layout, options?)` | Zegt zonder iets te wijzigen of `restoreLayout()` de opname aanneemt, en welke id's het overslaat of achteraan toevoegt. |
| `restoreLayout(layout, options?)` | Zet een bewaarde layout terug, optioneel met een ander grid. |
| `saveBaseline()` | Maakt de huidige staat het doel van `reset()`. |
| `reset()` | Zet alle blocks terug naar de baseline en publiceert één `reset`-event. |

### Definities en adapters

| Functie | Doet |
|---|---|
| `register(definition, options?)` | Registreert een blockdefinitie in de catalogus. |
| `registerAdapter(id, adapter, options?)` | Registreert een adapter die definities kan mounten. |
| `listAdapters()` | Namen van alle adapters. |
| `list(filters?)` | Definities, filterbaar op `query`, `adapter`, `medium` en `category`. |
| `get(id)` | Eén definitie of `null`. Voor het levende block: `block(id)`. |

### Lifecycle van definities

| Functie | Doet |
|---|---|
| `mount(id, target, overrides?)` | Mount een definitie via haar adapter in een doelelement. |
| `unmount(target)` | Haalt een gemount block weer weg. |
| `remount(id, target, overrides?)` | Unmount en mount in één stap. |
| `snippet(id, overrides?)` | Geeft de codesnippet van een definitie terug. |
| `address(id)` | Geeft de deeplink-URL van een block terug. |

### Declaratieve pagina's

| Functie | Doet |
|---|---|
| `hydrate(target?, options?)` | Maakt van HTML-blocks in een veld levende blocks met responsive spans, auto-fit, deeplinks en bezoekersopslag. Geeft het veld terug met een `blocksPage`-object. Opties: `storage`, `breakpoints`, `fixedMediaSelector`, `viewportLead`, `address`. |
| `resolveAddress(url?, options?)` | Haalt het block uit `?block=` of de hash uit de dock, scrolt ernaartoe en markeert het. |
| `bindSearch(input, options?)` | Koppelt live filteren met diakritiek-ongevoelige ranking aan een zoekveld en zijn items. Opties: `items`, `status`, `root`, `shortcut`, `focus`. |

Het `blocksPage`-object van een gehydrateerd veld biedt `currentLayout()`,
`applyComposition(pageLayout)` en `fitContent()`.

### Eigenschappen

Leesbaar: `columns`, `rows`, `layout`, `variants`, `labels`, `field`.

Leesbaar en schrijfbaar: `rowHeight`, `dockPosition`, `draggable`,
`resizable`, `font`, `variant`, `colorArray`, `colorVariation`,
`inversionVariation`.

## Blockcontroller (`BlockController`)

| Lid | Doet |
|---|---|
| `menu(name, options?)` | Stelt titelbalk en menuknoppen in. |
| `dock(value?)` | Verplaatst het block naar of uit de dockrail zonder te verwijderen. |
| `pin(value?)` | Markeert als favoriet; favorieten blijven vooraan en negeren `dock()`. |
| `summary(content)` | Korte inhoud voor de dockchip, of `null` om te wissen. |
| `span(columns, rows)` | Grootte in gridunits. |
| `place(column, row)` | Vaste positie in fixed-grid. |
| `fitHeight()` | Past de rijspan aan aan de inhoud; geeft terug of er iets veranderde. |
| `describe(options?)` | Serialiseert het levende block tot een registreerbare definitie voor de `html`-adapter. |
| `remove()` | Verwijdert het block definitief. |

Leesbaar: `id`, `element`, `content`, `layout`. Leesbaar en schrijfbaar: `title`, `color`,
`variant`, `minimized`, `docked`, `pinned`, `draggable`.

## Adapterinterface (`BlockAdapter`)

Een adapter levert `mount(context)` en optioneel `ready(context)`,
`unmount(mounted)` en `snippet(context)`.

## Events op het veld

| Event | Wanneer |
|---|---|
| `blocks:reorder` | Na een verplaatsing met pointer of toetsenbord, met id, modus, indices, posities en richting. |
| `blocks:resize` | Na een spanwijziging via de resize-lijnen, met as, oude en nieuwe grootte. |
| `blocks:change` | Bij `add`, `compact`, `dock`, `undock`, `pin`, `unpin`, `minimize`, `restore`, `remove`, `reset`, `layout`, `grid`, `title`, `color`, `variant` en `batch`. |

## Fouten en meldingen

Elke fout draagt een vaste `error.code` (type `BlocksErrorCode`). Wat het
systeem weigert of overslaat zonder fout, gaat naar de optie `onIssue` van
`createBlocksSystem()`, met een eigen code (type `BlocksIssueCode`). De
volledige lijsten staan in `blocks.system.d.ts` en in [`api.json`](api.json).

## Storage-module (`blocks.storage.mjs`)

| Export | Doet |
|---|---|
| `createBlocksStorage(adapter)` | Wikkelt een eigen adapter in de storage-interface met `load(keys?)` en `commit(change)`. |
| `createJsonStorage({ directory, documents, missing? })` | Opslag in JSON-bestanden via de File System Access API. Met `missing: "null"` is een bestand dat nog niet bestaat een leeg document, en maakt de eerste `commit()` het aan. |
| `createHttpStorage({ endpoint, fetch? })` | Opslag via een HTTP-endpoint. |
| `BlocksStorageConflictError` | Fout bij een revisieconflict tijdens `commit()`; `error.code` is `BLOCKS_STORAGE_CONFLICT`. |

Elke fout die de opslagmodule zelf gooit, draagt een vaste `error.code` (type
`BlocksStorageErrorCode` in `blocks.storage.d.ts`, en `storage.errorCodes` in
[`api.json`](api.json)). Fouten van het bestandssysteem, `fetch` of
`JSON.parse` gaan ongewijzigd door.

De bron `blocks.system.mjs` bevat daarnaast interne hulpfuncties voor meten,
slepen en rendering. Die zijn niet geëxporteerd en staan hier bewust niet bij.
