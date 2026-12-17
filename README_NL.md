# blocks.system

**[Home](https://seb-prjcts-be.github.io/blocks.system/)** ·
**[Handleiding](https://seb-prjcts-be.github.io/blocks.system/docs/)** ·
**[API](https://seb-prjcts-be.github.io/blocks.system/docs/api.html)**

`blocks.system` is een dependencyvrije ESM-browserkern voor individueel
adresseerbare HTML, SVG, canvas, custom elements en adaptergestuurde inhoud.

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

  const blockHallo = blocks.add("<p>hallo</p>", {
    id: "block-hallo",
    title: "hallo"
  });
  blockHallo.span(2, 1);
  blockHallo.place(1, 1);
</script>
```

De naamgeving is bewust: `blocks` is het geconfigureerde systeem; iedere
teruggegeven controller begint met `block`. Voor gebruik zonder configuratie
exporteert de module ook het gedeelde `system`, globaal als
`window.blocks.system`, plus `startBlock()`:

```js
import { startBlock } from "./blocks.system.mjs";

const blockHallo = startBlock("<p>hallo</p>", { title: "hallo" });
```

Zonder `attach()` maakt een systeem zelf een veld aan het einde van de body,
een block begint `regular` (geef `variant: "random"` mee voor een kansgestuurde
trekking) en een kort block in de vrije layout houdt een minimale breedte
(`--blocks-block-min-width`, 180px). In een rasterlayout mogen `span` en
`place` met `add()` mee: `blocks.add(inhoud, { span: [2, 1], place: [1, 1] })`.

`colorVariation` geldt alleen voor nieuwe blocks waarvan de variant uit `random`
wordt bepaald: `0.2` geeft de CSS-kleuren uit `colorArray` twintig procent van het
bereik. `inversionVariation: 0.5` maakt de helft van de overige monochrome
blocks `inverse`; de andere helft blijft `regular`. Standaard is kleur `0` en
inversie `1 / 3`, gelijk aan de eerdere zwart-witverdeling. Een expliciete
blockvariant wint altijd en bestaande blocks verkleuren nooit achteraf.

`colorArray` is volledig van de gebruiker. De array aanvaardt CSS-kleurwaarden
zoals namen, hex, `rgb()` of `var()` en is standaard `[]`; voor een positieve
`colorVariation` moet je dus minstens één kleur opgeven. De CMY-array hierboven
is alleen de keuze van dit voorbeeld. De library bezit geen RGB/CMY-palet.

## Midden

`blocks.add(content)` aanvaardt vertrouwde HTML, een object uit de DOM
(bijvoorbeeld een element) of een functie die een van beide teruggeeft. Geef
onvertrouwde tekst nooit als HTML door; maak een element en gebruik
`textContent`.

Eén `block…`-controller bezit het menu, de span, plaats, variant,
minimaliseerstatus en verwijdering van één object:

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

### Automatische flow en persoonlijke layout

Gebruik `layout: "flow-grid"` wanneer blocks wel een startgrootte maar geen vast
adres nodig hebben. De browser plaatst ze dan in DOM-volgorde zonder gaten
achteraf dicht te vullen. Voeg ze in de gewenste startvolgorde toe; sorteren op
titel blijft een keuze van de toepassing:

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

Verslepen verandert in deze modus de volgorde. Versleep de dunne rechter- of
onderrand om de span in volledige rastereenheden aan te passen; met focus doen
de pijltjestoetsen hetzelfde. Minimaliseren behoudt de titelbalk maar geeft de
extra rijen vrij, zodat volgende blocks automatisch opschuiven.

`exportLayout()` geeft alleen layoutstatus terug (`version: 1`, de gekozen
modus, id's, volgorde, spans, vaste plaatsen waar van toepassing en
minimaliseer-, dock- en pinstatus), nooit blockinhoud. Daarom past
`localStorage` goed voor een persoonlijke layout in één browser. Bewaar de
standaard per rol in de toepassing en herstel daarna de lokale afwijking met
een sleutel per rol:

```js
const rol = document.body.dataset.role || "student";
const opslagSleutel = `blocks.system:dashboard:${rol}`;

try {
  const opgeslagenLayout = localStorage.getItem(opslagSleutel);
  if (opgeslagenLayout) blocks.restoreLayout(JSON.parse(opgeslagenLayout));
} catch (error) {
  console.warn("De opgeslagen blocklayout is genegeerd.", error);
}

function bewaarLayout() {
  localStorage.setItem(opslagSleutel, JSON.stringify(blocks.exportLayout()));
}

for (const eventNaam of ["blocks:reorder", "blocks:resize", "blocks:change"]) {
  blocks.field.addEventListener(eventNaam, bewaarLayout);
}
```

`reset()` zet elk block terug naar zijn basis. Standaard is dat de toestand bij
`add()`, en dat is te vroeg voor een toepassing die spans en volgorde pas
daarna bepaalt. Roep `saveBaseline()` aan zodra de redactionele indeling klaar
is en vóór de persoonlijke indeling wordt teruggezet; `reset()` keert dan naar
die indeling terug, en later toegevoegde blocks sluiten achteraan aan:

```js
pasRedactieIndelingToe();
blocks.saveBaseline();
if (opgeslagenLayout) blocks.restoreLayout(JSON.parse(opgeslagenLayout));
terugzetKnop.addEventListener("click", () => {
  localStorage.removeItem(opslagSleutel);
  blocks.reset();
});
```

`localStorage` hoort bij één browserprofiel en is geen accountdatabase. Gebruik
pas een serveropslag zoals SQLite wanneer layout of inhoud aangemelde personen
over meerdere apparaten moet volgen, gedeeld wordt of centraal beheer nodig
heeft. De kern blijft in beide gevallen opslagneutraal.

Een responsieve pagina gebruikt per breakpoint vaak een ander raster en andere
spans. Geef het doelraster mee aan `restoreLayout(layout, { grid })`, zodat spans
en raster in één stap wisselen; eerst de spans of eerst het raster zetten
weigert telkens de set die niet in het andere raster past. Items in
`restoreLayout()` mogen ook `span` en `place` weglaten (bijvoorbeeld
`{ id, docked, pinned }`) wanneer een pagina alleen bezoekersvolgorde en dock-
of pinstatus bewaart en de actuele breakpoint-spans behoudt. Heeft het
doelraster te weinig kolommen of overlapt een opgeslagen plaats een vast block,
dan verandert er niets.

```js
blocks.restoreLayout(compacteLayout, { grid: { columns: 4, rows: 24 } });
```

`setGrid(columns, rows)` legt de kolommen vast en zet het minimum aantal rijen.
De rijen zelf volgen de inhoud: spans, plaatsen, drops, minimaliseren, docken en
`hidden` laten ze groeien en krimpen, en `blocks.rows` geeft altijd het actuele
aantal. Alleen een block breder dan het raster wordt geweigerd, met een
`RangeError` waarvan `error.code === "BLOCKS_GRID_TOO_SMALL"`.

Standaard delen alle rijen de veldhoogte (`1fr`), dus de pagina is eigenaar van
de hoogte. Geef `rowHeight: 128` (pixels) mee om die eigenaarschap aan de
library te geven: rijen worden vaste tracks en het veld groeit en krimpt met
zijn rijen.

### Declaratieve paginahydratie, adressprongen en zoeken

Staan de blocks van een pagina al in de HTML, dan maakt
`blocks.hydrate(target?, options?)` er ter plaatse een veld van. `target` is een
`[data-content-page]`-element of zijn ouder; zonder `target` neemt het de eerste
`[data-content-page]` op de pagina. Elk direct `[data-content-block]`-kind wordt
één block.

```html
<section id="page" data-content-page="contact.html"
         data-grid-wide-columns="12" data-grid-wide-rows="4">
  <article data-content-block data-block-id="contact" data-block-title="Contact"
           data-block-span-wide="6 2" data-block-copy>
    <h2>Contact</h2>
    <p><a href="mailto:info@example.test">info@example.test</a></p>
  </article>
  <footer data-content-footnote><p>Bijgewerkt in oktober.</p></footer>
</section>
```

```js
const field = blocks.hydrate("#page");
```

Zonder opties doet `hydrate()` het volgende:

- Het leest het raster en de spans per breedtemodus (`wide` vanaf 1080px,
  `medium` vanaf 680px, `compact` daaronder) en past elk block aan zijn inhoud
  aan.
- Het veld neemt het `id` van de bron over, zodat `#page` nu het veld is. Het
  krijgt de klasse `blocks-system-page`.
- De eerste kop van elk block krijgt `blocks-system-heading-hidden`, want de
  titel staat al in de titelbalk. Die klasse is een haak: verberg ze visueel in
  je eigen CSS.
- Een block met `data-block-copy` krijgt een kopieerknop.
- `[data-content-footnote]` verhuist naar `footer.blocks-system-footnotes` na
  het veld.
- De volgorde, de gedockte en de vastgezette blocks van de bezoeker komen in
  `localStorage` onder `blocks.system:layout:` plus de paginanaam. Zolang er iets
  bewaard is, zet een `button.blocks-system-reset` de pagina terug.
- Het roept `resolveAddress()` aan.

Vijf opties veranderen dat: `storage` (een ander voorvoegsel, of `false` om
niets te bewaren), `breakpoints`, `fixedMediaSelector`, `viewportLead` en
`address: false`. Het teruggegeven veld draagt `field.blocksPage`
(`{ blocks, controllers, currentLayout(), applyComposition(pageLayout), fitContent() }`);
loop over `controllers` wanneer een site er eigen klassen of kleuren aan wil
geven.

`blocks.resolveAddress(url?, options?)` leest `?block=` of `#id` uit `url`, of
uit de huidige locatie. Een gedockt block komt eerst terug in het raster. De
pagina scrolt naar het block, en bij `?block=` krijgt het
`data-block-addressed="true"`, gedurende `highlightDuration` milliseconden
(2600) of tot de volgende klik of toets.

`blocks.list({ query, adapter, medium, category })` negeert accenten in een
zoekvraag (`é` vindt `e`) en rangschikt de treffers: eerst de titel, dan de rest
van de definitie. Een zoekvraag van meerdere woorden vindt definities waarin elk
woord voorkomt. `blocks.bindSearch(input, options?)` koppelt die rangschikking
aan een zoekveld op de pagina:

```html
<div hidden>
  <input id="search" type="search">
  <p id="search-status"></p>
</div>
<ul>
  <li data-search-item data-search="openingsuren"><a href="contact.html">Contact</a></li>
</ul>
```

```js
blocks.bindSearch("#search", { status: "#search-status" });
```

Items zijn `[data-search-item]`-elementen. Elk item wordt gevonden via
`data-title` (of zijn eerste link), `data-page` en `data-search` (of zijn
tekst). Is het omhulsel van het zoekveld verborgen, voor pagina's zonder
JavaScript, dan maakt `bindSearch()` het zichtbaar. Tijdens het typen toont een
`ul.blocks-system-search-results` na dat omhulsel de treffers, de beste eerst,
en wijken de blocks met items. `Enter` opent de eerste treffer, `Escape` maakt
het veld leeg, en `/` of `?focus=search` zet de cursor erin. De opties zijn
`items`, `status`, `root`, `shortcut` (`false` zet `/` uit) en `focus`. De
statusteksten komen uit `labels`.

### Optionele inhoudsopslag

De aparte entrypoint `blocks.system/storage` bewaart geen inhoud in de
blockkern. Hij geeft lokale JSON en een HTTP-backend wel hetzelfde kleine
contract: `load(keys)` levert documenten plus een revisie; `commit()` bewaart
een set documenten en nieuwe assets tegen die revisie. Een verouderde revisie
stopt met `BlocksStorageConflictError` in plaats van nieuwer redactiewerk te
overschrijven.

```js
import { createJsonStorage } from "blocks.system/storage";

const projectmap = await showDirectoryPicker({ mode: "readwrite" });
const storage = createJsonStorage({
  directory: projectmap,
  documents: {
    page: "content/pages/contact.json",
    composition: "content/composition.json"
  }
});

const snapshot = await storage.load(["page", "composition"]);
await storage.commit({
  revision: snapshot.revision,
  documents: snapshot.documents,
  assets: [{ path: "images/beheer/foto.jpg", file }]
});
```

`createHttpStorage({ endpoint })` biedt exact hetzelfde browsercontract via
JSON voor lezen en multipart voor documenten plus bestanden. De server mag dat
bijvoorbeeld met PHP en SQLite transactioneel uitvoeren; authenticatie,
autorisatie, validatie en de concrete documentschema's blijven bewust bij de
toepassing. `createBlocksStorage(adapter)` laat een derde backend hetzelfde
contract implementeren.
Elke fout die de opslagmodule zelf gooit, draagt een vaste `error.code`:
`BLOCKS_STORAGE_INVALID_ARGUMENT`, `BLOCKS_STORAGE_UNKNOWN_DOCUMENT`,
`BLOCKS_STORAGE_MISSING_DOCUMENT`, `BLOCKS_STORAGE_ASSET_EXISTS`, `BLOCKS_STORAGE_CONFLICT` of
`BLOCKS_STORAGE_HTTP` (met `error.status`). Fouten van het bestandssysteem,
`fetch` of `JSON.parse` gaan ongewijzigd door.
Een ingesteld JSON-document waarvan het bestand nog niet bestaat, gooit bij
`load()` `BLOCKS_STORAGE_MISSING_DOCUMENT`. Met
`createJsonStorage({ ..., missing: "null" })` lees je het als `null`; de eerste
`commit()` maakt het bestand dan aan.

De ingebouwde varianten zijn `regular` en `inverse`; inverse wisselt papier en
inkt over het inhoudsvlak. Een kleur uit je array gebruikt één generieke
`color`-state en vult alleen de titelbalk, terwijl het blockpapier en de
gerenderde inhoud neutraal blijven. Het menu kiest automatisch de systeeminkt
of het systeempapier met het sterkste contrast tegen de gekozen kleur. Elk
block behoudt dezelfde dunne zwarte begrenzing en krijgt hetzelfde sterkere
zwarte kader bij mouseover of toetsenbordfocus. Andere expliciete
variantnamen blijven haken voor je eigen CSS, maar de library geeft ze geen
ingebouwde kleurstijl.

## Einde

Gebruik alleen een adapter wanneer inhoud een mountcyclus, cleanup of
herbruikbare definitie nodig heeft. De kern krijgt nooit rendererspecifieke
kennis.

Een ingebouwde `html`-adapter mount en snippet definities met vertrouwde
`markup` — dezelfde vertrouwensgrens als `add(content)`. Een definitie mag ook
de `url` dragen van de pagina waar het block woont; `address(id)` linkt dan
naar die pagina in plaats van naar de gedeelde `catalogUrl`. Een levend
`add()`-block serialiseert zichzelf naar zo'n definitie met
`block.describe({ url })`, zodat een andere pagina het kan registreren
(bijvoorbeeld via `createBlocksSystem({ blocks })`) en de echte inhoud toont in
plaats van een parafrase. Registreer alleen definities uit bronnen die je
vertrouwt: de `markup` van een definitie wordt overal als HTML geïnjecteerd,
dus registreer nooit ongecontroleerd opgeslagen of door gebruikers aangeleverde
definities.

```js
blocks.registerAdapter("block-melding", {
  mount({ host, settings }) {
    const blockMeldingNode = document.createElement("p");
    blockMeldingNode.textContent = settings.text;
    host.appendChild(blockMeldingNode);
    return blockMeldingNode;
  }
});

blocks.register({
  id: "block-welkom",
  label: "welkom",
  adapter: "block-melding",
  medium: "html",
  defaults: { text: "hallo" }
});
```

### Levende blocks, controleren en opruimen

`get()` en `list()` geven definities uit de catalogus terug. De blocks die op
de pagina staan, krijg je met `block()`, `blocks()` en `blockOf()`:

```js
const blockNotities = blocks.block("notities");      // het levende block, of null
blocks.blocks().forEach((block) => console.log(block.id, block.title, block.layout));
blocks.blockOf(event.target)?.dock();                // vanuit elk element in een block

blockNotities.title = "Notities, herzien";           // wijzigt de tekst, houdt de knoppen

const bewaard = blocks.exportLayout();               // draagt het raster waarvoor het gemaakt is
const controle = blocks.checkLayout(bewaard, { grid: bewaard.grid });
if (controle.ok) blocks.restoreLayout(bewaard, { grid: bewaard.grid });

blocks.batch(() => {                                 // één blocks:change van het type "batch"
  blockNotities.span(2, 2);
  blockNotities.minimized = false;
});

blocks.destroy();                                    // blocks, veld, hydrate() en bindSearch() ongedaan
```

- `block.layout` leest de huidige `{ span, place }` van één block.
- `checkLayout()` wijzigt niets. Het zegt of `restoreLayout()` de opname
  aanneemt, welke `unknownIds` het overslaat en welke `missingIds` het
  achteraan toevoegt.
- `batch(fn)` voert elke wijziging meteen uit en houdt alleen de events tegen.
  Daarna volgt één `blocks:change`, met `ids` en de tegengehouden events in
  `changes`.
- `destroy()` verwijdert elk block, laat het veld los en stopt de observers
  en luisteraars van `hydrate()` en `bindSearch()`. Een gehydrateerde pagina
  krijgt haar oorspronkelijke HTML terug. Er gaan geen events uit, en hetzelfde
  systeem kan daarna opnieuw beginnen.

Elke fout die blocks.system gooit, draagt een vaste `error.code`, zoals
`BLOCKS_GRID_TOO_SMALL`, `BLOCKS_OVERLAP` of `BLOCKS_DUPLICATE_ID`. De zin mag
veranderen, de code niet. Sommige dingen worden geweigerd zonder fout: een
onbekende optie in `add()`, `dock()` op een vastgezet block, een `hydrate()`
die niets vindt. Geef `onIssue` mee om ze te horen:

```js
const blocks = createBlocksSystem({ onIssue: console.warn });
```

De module exporteert ook `version`.

## API-overzicht

- Aanmaak: `createBlocksSystem({ catalogUrl, random, onIssue, layout, draggable, resizable, rowHeight, dockPosition, font, labels, variant, colorArray, colorVariation, inversionVariation, blockDefaults, blocks })`; `startBlock(content, options?)` op het gedeelde systeem.
- Gedeeld systeem: `attach`, `hydrate`, `setGrid`, `compact`, `fitHeight`, `saveBaseline`, `reset`, `exportLayout`, `restoreLayout`, `checkLayout`, `batch`, `destroy`, `block`, `blocks`, `blockOf`, `columns`, `rows`, `rowHeight`, `dockPosition`, `layout`, `draggable`, `resizable`, `font`, `labels`, `variant`,
  `variants`, `colorArray`, `colorVariation`, `inversionVariation`, `add`.
- Definities: `register`, `registerAdapter`, `list`, `get`, `listAdapters`, `bindSearch`.
- Levenscyclus: `mount`, `unmount`, `remount`, `snippet`, `address`, `resolveAddress`.
- Eén block: `title`, `layout`, `menu`, `docked`, `dock`, `pinned`, `pin`, `minimized`, `draggable`, `span`, `fitHeight`, `place`, `summary`, `describe`, `variant`, `color`, `remove`.

Toegankelijke menulabels volgen de documenttaal (`nl` of Engels) en zijn
overschrijfbaar via `createBlocksSystem({ labels: { move, moved, resize, minimize, dock, dockRail, undock,
pin, unpin, pinnedStaysVisible, restore, close, copy, copied, copyFailed, reset, resetTitle,
searchCount, searchHits, searchNone } })`. De zoeklabels vullen `{total}`, `{hits}` en `{query}`
in.
Elk block ontleent zijn toegankelijke naam aan zijn titelbalk
(`aria-labelledby`), en de dockrail heeft een eigen naam (`dockRail`). Eén
verborgen live-regio per systeem (`.blocks-system-status`, `role="status"`)
leest voor waar een verplaatsing met het toetsenbord landde (`moved` vult
`{title}`, `{position}` en `{total}` in) en of kopiëren lukte. Enter of spatie
op een versleepbare titel leest voor waar het block staat en hoe het verder
kan; er verschuift niets. Bij een vergrendelde layout verdwijnen menuheaders uit de toetsenbordvolgorde; hun actieknoppen blijven bereikbaar.

Ieder nieuw block krijgt standaard één omkeerbare sluitactie. Die verplaatst het
block naar een compacte dockrail (`dockPosition: "top"` of `"bottom"`), toont
daar de titelbalk en een optionele `block.summary(html)` en laat geen
rasterruimte achter; `block.dock(false)` herstelt het op zijn vorige positie, of
laat het naar de eerstvolgende vrije cel stromen als die plaats intussen bezet
is. Zet `menu.pin: true` of roep `block.pin()` aan om een block als favoriet
(`★`/`☆`) te markeren: in `flow-grid` blijven gepinde blocks vooraan in het
raster staan, kunnen ze niet gedockt worden zolang ze gepind zijn, en schuift
de logische terugkeerpositie van gedockte blocks mee op wanneer een ander block
ervoor gepind wordt. `title` is
optioneel: zonder titel heeft de titelbalk geen zichtbare tekst, terwijl het
block-`id` de toegankelijke fallbacknaam voor de knoppen blijft. Gebruik
`menu: false` om de volledige titelbalk weg te laten, of `blockDefaults.menu` en
een lokaal `menu`-object voor uitzonderingen. Destructief verwijderen blijft
een expliciete `remove()`-actie of `menu.close: true`; minimaliseren is alleen
nog beschikbaar via `menu.minimize: true`.
Met `menu.copy: true` verschijnt optioneel een knop die de gedecodeerde,
zichtbare tekst van het block kopieert en succes of mislukking kort meldt.

Verslepen via de menubalk van een block staat standaard aan. Tijdens het slepen
toont een magnetische preview waar het block zal landen, terwijl de andere
blocks stilstaan. In `fixed-grid` blijft een vrije doelcel gestippeld; een
bezette neerwaartse doelcel wordt vol met een `↓`. Bij loslaten behouden de
verdrongen blocks hun kolom en settelen ze samen omlaag. In `flow-grid`
verandert slepen alleen de DOM-volgorde en krijgen blocks nooit vaste adressen. Focus dezelfde header en
gebruik de pijltjestoetsen voor dezelfde rasterbeweging zonder pointer. Na een
pointer- of toetsverplaatsing vuurt de surface `blocks:reorder` met één vaste
detailvorm: `id`, `input`, `mode`, `key`, indices, rasterposities en richting.
Zet `blocks.draggable = false` om de hele layout te vergrendelen, of
`block.draggable = false` om één block vast te zetten.

Gebruik `blocks.compact()` alleen wanneer je in `fixed-grid` expliciet gaten
wil vullen. De
methode houdt ieder geplaatst block in zijn kolom en bewaart de verticale
volgorde van blocks met overlappende kolommen; het ingestelde raster verkleint
niet stilzwijgend. Daar blijft `block.minimized` inklappen op dezelfde plaats;
in `flow-grid` behoudt het één titelbalkrij en schuiven latere blocks omhoog.
Bij `remove()` veranderen de adressen van andere fixed-grid-blocks nooit; het
gat blijft bewust bestaan totdat de toepassing `compact()` aanroept. In
flow-grid herschikt verwijdering vanzelf door de DOM-volgorde. Het veld vuurt
`blocks:change` voor `add`, `compact`, `dock`, `undock`, `pin`, `unpin`,
`minimize`, `restore`, `remove` en `reset`, plus `layout` wanneer de span,
plaats of gemeten hoogte van één block verandert, `grid` wanneer de kolommen
of rijen veranderen, `title` wanneer de tekst van een titelbalk verandert,
`color` en `variant` wanneer `block.color` of `block.variant` echt verandert, en
`batch` na `blocks.batch(fn)`. Samen dekken ze alles wat `exportLayout()`
vastlegt.
Gebruik `block.fitHeight()` na een inhoudswijziging om de werkelijk gerenderde
hoogte op de huidige breedte te meten en de kleinste volledige rijspan toe te
passen. Zolang een block actief met de pointer wordt versleept
(`[data-dragging]`), keert `block.fitHeight()` meteen terug zonder de drag te
onderbreken of de preview te meten. `blocks.fitHeight()` doet dat voor alle
levende blocks; geef in een gemengde compositie een iterable met levende
block-ID's aan `blocks.fitHeight(ids)`. De consumer blijft verantwoordelijk voor
het opnieuw packen of vergroten van het totale raster. Meet alleen
inhoudsgedreven blocks: media die bewust een door de toepassing gekozen span
vullen, behouden die span en horen niet in de geselecteerde meting.
Het native `hidden`-attribuut op het element van een block haalt het uit het
raster; meten, toetsverplaatsingen en pointerdrops laten zijn span, plaats en
relatieve DOM-positie ongemoeid tot het terugkeert.
Trackpad- en wheelscroll boven gewone blockinhoud blijft de pagina scrollen;
alleen echt overlopende binneninhoud scrollt eerst lokaal.
De gemeten werking en grenzen staan duurzaam in
[`docs/DRAG-BEHAVIOR.md`](docs/DRAG-BEHAVIOR.md).

Bekijk de [API-reference](https://seb-prjcts-be.github.io/blocks.system/docs/api.html)
voor argumenten en returnwaarden. Publieke installatiesnippets zijn op de
onveranderlijke `v0.7.0` vastgezet, dezelfde bron die de uitgebrachte docs
vermelden.

## Gecontroleerde status

Op 2026-12-17 bevat release `v0.7.0` de gedocumenteerde publieke werking: één
onveranderlijk layoutmodel, inhoudsgestuurde rijen met een optionele
`rowHeight`, `startBlock()` zonder configuratie, beweging in fixed- en
flow-grid, flow-grid-resize, atomaire layoutopslag, minimalisering die rijen
vrijgeeft, favorieten die vooraan blijven, een dockrail boven of onder het
raster met eigen ruimte en een optionele samenvatting per chip, `reset()` met
een `saveBaseline()`-doel,
`compact()`, adapters, `hydrate()` voor bestaande markup,
`resolveAddress()` en `bindSearch()`, opzoeken met onder meer `block(id)`,
`checkLayout()`, `batch()`, `destroy()`, foutcodes met `onIssue`,
events, TypeScript-declaraties, home, manual en
reference. De eerste echte consument, de Lucas Gent-site, draait erop zonder
rasteromwegen.

Lokaal geslaagd:

- Minified ESM, runtimecontracten, TypeScript, docs/API-contracten, presentatie,
  gegenereerde fallback en package-inhoud.
- Apache/XAMPP: home, manual, reference en de flow-grid-proef geven elk HTTP 200.
- Gerichte browserchecks dekken de fixed-grid-documentatie en flow-grid-volgorde,
  resize, minimalisering en layoutherstel.

`v0.7.0` is de recentste onveranderlijke publieke release; de toevoegingen en
migratiestappen staan in [`docs/releases/v0.7.0.md`](docs/releases/v0.7.0.md).
De toevoeging van `v0.6.1` staat in [`docs/releases/v0.6.1.md`](docs/releases/v0.6.1.md).
De toevoegingen van `v0.6.0` staan in [`docs/releases/v0.6.0.md`](docs/releases/v0.6.0.md).
De breaking changes en migratiestappen van `v0.5.0` staan in
[`docs/releases/v0.5.0.md`](docs/releases/v0.5.0.md). De correctie van de
`v0.4.2`-releasegrens staat in [`docs/releases/v0.4.2.md`](docs/releases/v0.4.2.md); de
documentatiefixes staan in [`docs/releases/v0.4.1.md`](docs/releases/v0.4.1.md)
en de eerdere breaking changes en migratienotities blijven in
[`docs/releases/v0.4.0.md`](docs/releases/v0.4.0.md).
De `v0.4.0`-lijn verving `snap` plus `placement` door één onveranderlijke `layout`:
`free`, `fixed-grid` of `flow-grid`. Verwijderde opties stoppen meteen
met hun exacte vervanging, zodat geen hybride layout meer kan ontstaan.

## Ontwikkelen

```powershell
npm install
npm run check
```

`npm run check` bouwt de minified module opnieuw en controleert
API, docs, lokale links en de echte showcase-layout in
headless Chrome. Stel `CHROME_PATH` in wanneer Chrome of Edge niet op een
standaardlocatie staat.

MIT-licentie. Ontwikkeld door Sebastien Vanblaere.
