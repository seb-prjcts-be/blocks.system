# Logboek voor de Lucas Gent-clone

De Lucas Gent-site (`C:\server\htdocs\lucasgent_clone_blocks`, op GitHub
`seb-prjcts-be/lucasgent_blocks_system`) laadt deze lib
van jsDelivr op één vaste commit: `BLOCKS_SYSTEM_REF` in `index.php`. Een
wijziging hier bereikt de site dus pas wanneer die regel verandert. Dit bestand
houdt bij wat er sinds de huidige pin veranderde en wat dat voor de site
betekent.

Elke wijziging aan de lib die de site kan raken, komt hier bij. Verzet je de
pin, schrijf dan de nieuwe commit bovenaan en ruim de afgewerkte lijst op.

## Stand

| | |
|---|---|
| Pin in de clone | tag `v0.7.0` (`index.php`, regel 47), sinds 2026-12-17 |
| Vorige pin | `73036ee` |
| Clone-commit van de pin | `b4c6d24`, 2026-12-17 |
| Lib sinds de pin | alleen een testfix (Chrome-starttijd in de testharness) |

De rondes van 2026-11-10 en 2026-12-17 zitten in de pin. Ze blijven staan als
naslag tot de volgende ronde.

## Ronde van 2026-12-17: toegankelijkheid, kleur en variant, opslagcodes

Zit in de pin sinds `v0.7.0`. Eerst nagekeken door te lezen en te zoeken in de
clone, daarna in de cloud gedraaid (zie de uitslag onder de tabel).

| Wijziging in de lib | Wat de clone merkt |
|---|---|
| Elk block met een titelbalk krijgt `aria-labelledby`; de titel krijgt een `id` | Niets zichtbaars. Beeldtegels hebben geen titelbalk en krijgen niets. |
| De dockrail heet `dock` in plaats van de knoptekst | Alleen voor een schermlezer. |
| Eén verborgen `p.blocks-system-status` aan het einde van de body | Onzichtbaar met de CSS van de lib. Een controle die de kinderen van `body` telt, ziet er één meer. |
| `blocks:change` met type `color` en `variant` | `js/blocks-page.mjs` regel 94 en `beheer/page-editor.mjs` regels 939, 948 en 1379 zetten `color` of `variant`, dus die events komen nu. `js/vierkant-raster.mjs` (`VERANDERINGEN`, regel 45) en het bewaren van `hydrate()` werken met een vaste lijst en slaan ze over. |
| `color` en `variant` gooien `BLOCKS_REMOVED` op een verwijderd block | De editor zet ze alleen via `if (controller)` op een levend block. |
| De Nederlandse zoekstatus zegt `29 blocks` in plaats van `29 blokken` | Zichtbaar op `/kaart` (`.kaart-zoek__stand`). De site zegt zelf al "weggezette blocks". Wil je "blokken" houden: geef `searchCount`, `searchHits` en `searchNone` mee in `js/kaart.mjs`. |
| Opslagfouten dragen een code | De clone laadt `blocks.system/storage` in de import map, maar ik vond geen code die het gebruikt. |

Uitslag in de cloud (2026-12-17), met `php -S` en jsDelivr omgeleid naar de
bestanden van de tag:

- Zeven pagina's op 1440, 1024, 390 en 320 px meten identiek op `73036ee` en
  `v0.7.0`: geen horizontale overloop, geen afgesneden of verschoven blocks,
  geen paginafouten. De enige consolefouten zijn de ontbrekende beelden uit
  `mediakhsl`, op beide pins.
- `/kaart` toont `134 blocks` en na een zoekopdracht `4 van 134 blocks, beste
  treffer bovenaan`.
- De startpagina heeft zes blocks met `aria-labelledby` en de verborgen
  statusregel.

Nog na te kijken op PRJCTS01 met `node scripts/check.mjs`: de editor (kleur en
variant wijzigen, daarna bewaren). De cloud draait die poort niet, want ze
verwacht Apache op `localhost`.

## Uitslag van de test (2026-11-10, PRJCTS01)

Eerst lokaal: met `BLOCKS_SYSTEM_LOCAL = true` laadde de clone de lib van
schijf op commit `73036ee`. Daarna op de pin zelf, van jsDelivr; de bestanden
daar zijn byte voor byte gelijk aan die op schijf.

- **Poort, lokaal:** `node scripts/check.mjs` met Node 24.16: alle 9
  controles groen. Daarin zitten 28 pagina's op 4 breedtes, de kaart, een echte
  blockdrag, de redactietransactie met herstel en een foutloze console.
- **Poort, op de pin:** de eerste keer 8 van 9. De controle "lopende tekst na
  een afbeelding" in `scripts/check-navigatie.mjs` (regel 483) wacht hoogstens
  twee seconden op het bewaren in de editor en haalde dat niet. Die controle
  slaagde daarna twee keer apart, en de volledige poort erna was 9 van 9. Het
  is dus een hapering in de tijd, geen fout in de lib; ze staat hier omdat ze
  kan terugkomen.
- **In de browser:** de startpagina, `praktisch` en `kaart` laden zonder
  consolefouten. Een block naar de dock en terug geeft de events `dock` en
  `undock` en dezelfde indeling als voordien. Zoeken op de kaart geeft
  treffers. `blocksPage.blocks.block(id)` geeft voor elk block dezelfde
  controller als `blocksPage.controllers`.
- **Niet met de hand bekeken:** de editor in beheer (block toevoegen en
  verslepen). De poort dekt de redactie en de blockdrag wel.

## Ronde van 2026-11-10: tien verbeteringen, eerste deel

Uitgangspunt: alles komt erbij, niets van wat de clone gebruikt verandert van
gedrag. Hieronder staat per wijziging wat ik in de clone nagekeken heb. Dat
nakijken was lezen en zoeken in de code van de clone, niet draaien.

### Wat de clone zonder ingreep blijft doen

| Wijziging in de lib | Waarom de clone niets merkt |
|---|---|
| `exportLayout()` geeft ook `grid` terug | De clone leest alleen `.blocks` (`js/vierkant-raster.mjs` regels 60, 71, 238, 308 en `scripts/probe-drag.mjs`). |
| `blocks:change` heeft de nieuwe types `add`, `title` en `batch` | `js/vierkant-raster.mjs` regel 27 werkt met een vaste lijst (`VERANDERINGEN`); onbekende types slaat ze over. `beheer/page-editor.mjs` luistert alleen naar `blocks:reorder`. |
| Elke fout draagt nu `error.code` | De zinnen zijn gelijk gebleven. Ik vond in de clone geen code die op een fouttekst of een foutcode van de lib test. |
| `restoreLayout()` is intern gesplitst in controleren en uitvoeren | Dezelfde controles in dezelfde volgorde, dezelfde events daarna. De clone geeft volledige items door met `version: 1`. |
| Events vertrekken langs één functie, `publish()` | Zelfde events, zelfde detail, zelfde volgorde, nog steeds op het veld en zonder opborrelen. |
| `hydrate()` en `bindSearch()` onthouden hoe ze op te ruimen zijn | Dat gebeurt alleen bij `destroy()`, en de clone roept dat niet aan. |
| `blocks.system.css` | Ongewijzigd. |

Eén zin veranderde: `building blocks verwacht een geldig host-element.` heet nu
`blocks.system verwacht een geldig host-element.` De clone gebruikt die tekst
niet.

### Waar je bij de test op let

- **`add`-events.** `add()` vuurt nu `blocks:change` met type `add`.
  `beheer/page-editor.mjs` regel 1367 roept `blocks.add()` aan terwijl het
  raster luistert. Het raster hoort dat type over te slaan. Klopt dat niet, dan
  zie je het aan een extra herindeling bij het toevoegen van een block in de
  editor.
- **De min-bestanden.** De clone laadt wat `index.php` kiest; kijk na of dat
  `blocks.system.mjs` of `blocks.system.min.mjs` is. Beide zijn opnieuw gebouwd.

### Wat de clone eenvoudiger kan maken

Niet nodig, wel mogelijk zodra de pin verzet is.

| Nu in de clone | Kan worden | Winst |
|---|---|---|
| `blocksPage.controllers.find((c) => c.id === id)` (`beheer/page-editor.mjs` regel 1338) | `blocksPage.blocks.block(id)` | Vindt ook blocks die de editor later met `add()` toevoegde. `controllers` is de lijst van het moment van `hydrate()`. |
| Lus over `blocksPage.controllers` met `remove()` (`beheer/page-editor.mjs` regel 1460) | lus over `blocksPage.blocks.blocks()` | Zelfde reden: neemt ook later toegevoegde blocks mee. |
| De vlag `bezig` rond een reeks `restoreLayout()`-aanroepen (`js/vierkant-raster.mjs`) | `blocks.batch(() => { ... })` | Eén melding na de reeks in plaats van luisteraars die zichzelf moeten negeren. Alleen doen als het de code korter maakt. |
| Geen zicht op stille weigeringen | `createBlocksSystem({ onIssue: console.warn })` tijdens ontwikkelen | Zegt waarom `hydrate()` niets deed of een `dock()` genegeerd werd. |
| Zelf uitzoeken of een opname past | `blocks.checkLayout(opname, { grid })` | Geen `try` rond `restoreLayout()` nodig. |

### Nog te doen

1. De editor in beheer eens met de hand bekijken: een block toevoegen en
   verslepen.

### Zo verzet je de pin een volgende keer

1. Main van de lib pushen; jsDelivr leest van GitHub.
2. In de clone `BLOCKS_SYSTEM_REF` in `index.php` op de nieuwe commit zetten.
3. De poort draaien in de clone, met Node 24. Ze meet dan de pin zelf:

   ```bash
   node scripts/check.mjs
   ```

4. De clone committen, en hier bovenaan de nieuwe pin invullen.

Wil je de lib eerst lokaal proberen: zet `BLOCKS_SYSTEM_LOCAL` in `index.php`
tijdelijk op `true`. De site laadt dan `..\blocks.system` van schijf. Commit
die schakelaar nooit op `true`.

## Wat bewust niet veranderde

Deze punten uit [`VERBETERINGEN.md`](VERBETERINGEN.md) zouden gedrag wijzigen
waar de clone op steunt. Ze wachten op een beslissing van Seb.

| Punt | Waarom het wacht |
|---|---|
| CSS meeleveren voor `blocks-system-heading-hidden`, `-reset`, `-search-results`, `-footnotes` | De clone heeft daar eigen regels voor in `css/blocks-layer.css`. Een regel in de lib kan die kruisen, zeker als de clone met CSS-lagen werkt. |
| De titel uit de kop halen als `data-block-title` ontbreekt | Een block dat nu bewust een lege titelbalk heeft, zou plots tekst tonen. |
| Events laten opborrelen | Een veld in een block zou zijn events aan het buitenste veld doorgeven. |
| In `restoreLayout()` een ontbrekende `docked`, `pinned` of `minimized` laten betekenen "behouden" | Nu betekent ontbreken `false`. Dat is uitgebracht gedrag. |
| De bewaarvorm van `hydrate()` in `localStorage` | Bezoekers van de site hebben al opgeslagen indelingen in de huidige vorm. |
| `data-block-place` en een vaste layout in `hydrate()` | Raakt de kern van hoe de site haar pagina's legt; vraagt eerst een ontwerp. |
