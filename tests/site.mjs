import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderReferenceFallback } from "../tools/render-reference-fallback.mjs";
import { DOCS_RELEASE } from "../docs/release.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const pages = [
  "index.html",
  "docs/index.html",
  "docs/system.html",
  "docs/api.html",
  "docs/reference-fallback.html",
  "docs/guide.html",
  "docs/guide-blocks.html",
  "docs/guide-finish.html",
  "docs/about.html",
  "docs/manual.html",
];

async function read(path) {
  return readFile(resolve(root, path), "utf8");
}

const pageHtml = Object.fromEntries(await Promise.all(pages.map(async (page) => [page, await read(page)])));
for (const [page, html] of Object.entries(pageHtml)) {
  assert.match(html, /<meta name="viewport"/, `${page} needs a viewport declaration`);
  assert.doesNotMatch(html, /\bBlocks\.System\b/, `${page} must preserve lowercase public naming`);

  const navigableHtml = html.replace(/<pre\b[\s\S]*?<\/pre>/gi, "");
  const references = [...navigableHtml.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  for (const reference of references) {
    if (/^(?:https?:|data:|#)/.test(reference)) continue;
    const clean = reference.split("#")[0].split("?")[0];
    if (!clean) continue;
    let target = resolve(dirname(resolve(root, page)), clean);
    if (!extname(target)) target = resolve(target, "index.html");
    await access(target);
  }
}

const creditedPages = [
  "index.html", "docs/index.html", "docs/api.html", "docs/reference-fallback.html"
];
for (const page of creditedPages) {
  const html = pageHtml[page];
  assert.equal((html.match(/class="site-credit"/g) || []).length, 1, `${page} must credit its author exactly once in the footer`);
  assert.match(html, /<footer[\s\S]*?<a class="site-credit" href="https:\/\/sebastienvanblaere\.be\/">blocks\.system by Sebastien Vanblaere<\/a>[\s\S]*?<\/footer>/, `${page} must link the author credit to the canonical personal site`);
}

const readme = await read("README.md");
const readmeNl = await read("README_NL.md");
const packageData = JSON.parse(await read("package.json"));
const packageLockData = JSON.parse(await read("package-lock.json"));
const docsContent = JSON.parse(await read("docs/content.json"));
assert.equal(pageHtml["docs/reference-fallback.html"], renderReferenceFallback(docsContent), "the no-JavaScript reference must be generated from the canonical JSON content");
const declarations = await read("blocks.system.d.ts");
const librarySource = await read("blocks.system.mjs");
const libraryCss = await read("blocks.system.css");
const siteCss = await read("docs/style.css");
const instrumentSansAssets = [
  "docs/assets/fonts/instrument-sans-latin.woff2",
  "docs/assets/fonts/instrument-sans-latin-ext.woff2"
];
await Promise.all(instrumentSansAssets.map((asset) => access(resolve(root, asset))));
const instrumentSansLicense = await read("docs/assets/fonts/OFL.txt");
assert.match(instrumentSansLicense, /SIL Open Font License, Version 1\.1/, "the local Instrument Sans files must retain their OFL license");
assert.doesNotMatch(siteCss, /https?:\/\/fonts\.(?:googleapis|gstatic)\.com/i, "site CSS must not request Google Fonts");
for (const asset of instrumentSansAssets) {
  const filename = asset.split("/").at(-1);
  assert.match(siteCss, new RegExp(`url\\("\\./assets/fonts/${filename}"\\)`), `site CSS must load ${filename} locally`);
}
const homeHtml = pageHtml["index.html"];
const manualHtml = pageHtml["docs/index.html"];
const apiHtml = pageHtml["docs/api.html"];
for (const page of ["index.html", "docs/index.html", "docs/api.html", "docs/reference-fallback.html"]) {
  assert.match(pageHtml[page], /blocks\.system\.css\?v=main-20260819-04/, `${page} must load the current block appearance stylesheet`);
}
const developmentGuide = await read("docs/development.md");
const releaseNotes = await read("docs/releases/v0.4.0.md");
const patchReleaseNotes = await read("docs/releases/v0.4.1.md");
const boundaryReleaseNotes = await read("docs/releases/v0.4.2.md");
const previousReleaseNotes = await read("docs/releases/v0.5.0.md");
const minorReleaseNotes = await read("docs/releases/v0.6.0.md");
const patchReleaseNotes061 = await read("docs/releases/v0.6.1.md");
const currentReleaseNotes = await read("docs/releases/v0.7.0.md");
const eli10Source = await read("docs/eli10-schema.mjs");
const vanillaWavesSource = await read("docs/vanilla-waves-demo.mjs");
const siteDemoFiles = [
  "docs/home.mjs",
  "docs/manual.mjs",
  "docs/reference.mjs",
  "docs/shell.mjs"
];
const siteDemos = Object.fromEntries(await Promise.all(siteDemoFiles.map(async (file) => [file, await read(file)])));
const referenceSectionsSource = await read("docs/reference-sections.mjs");

const docsShellEntries = [
  ["index.html", "docs/home.mjs"],
  ["docs/index.html", "docs/manual.mjs"],
  ["docs/api.html", "docs/reference.mjs"]
];
for (const [page, entry] of docsShellEntries) {
  const standaloneShell = pageHtml[page].match(/<script type="module" src="([^"]*shell\.mjs\?v=[^"]+)"><\/script>/)?.[1];
  const importedShell = siteDemos[entry].match(/from "(\.\/shell\.mjs\?v=[^"]+)"/)?.[1];
  assert.ok(standaloneShell, `${page} must load the shared shell directly for navigation`);
  assert.ok(importedShell, `${entry} must import the shared shell utilities`);
  const pageUrl = new URL(page, "https://blocks.system.test/");
  const entryUrl = new URL(entry, "https://blocks.system.test/");
  assert.equal(
    new URL(importedShell, entryUrl).href,
    new URL(standaloneShell, pageUrl).href,
    `${page} and ${entry} must resolve one identical shell module URL so navigation initializes once`
  );
}

assert.deepEqual(DOCS_RELEASE, {
  sourceRef: "v0.7.0",
  releaseStatus: "released",
  packageVersion: "0.7.0",
  stableRef: "v0.7.0",
  nextRelease: null,
  stableCdnBase: "https://cdn.jsdelivr.net/gh/seb-prjcts-be/blocks.system@v0.7.0"
}, "docs release metadata must identify the released v0.7.0 source");
assert.equal(DOCS_RELEASE.packageVersion, packageData.version, "docs metadata must reflect the current package version");
// Eén bestand zegt wat main heeft en de stabiele tag niet; de README's, het
// API-overzicht en WERKING.md verwijzen ernaar in plaats van het te herhalen.
const unreleasedNotesPath = "docs/releases/unreleased.md";
const unreleasedNotes = await read(unreleasedNotesPath).catch(() => null);
const unreleasedReaders = [
  ["README.md", readme],
  ["README_NL.md", readmeNl],
  ["docs/API-OVERZICHT.md", await read("docs/API-OVERZICHT.md")],
  ["docs/WERKING.md", await read("docs/WERKING.md")]
];
if (DOCS_RELEASE.releaseStatus === "unreleased") {
  assert.ok(unreleasedNotes, `${unreleasedNotesPath} must list what main has and ${DOCS_RELEASE.stableRef} does not`);
  assert.ok(unreleasedNotes.includes(`\`${DOCS_RELEASE.stableRef}\``), `${unreleasedNotesPath} must name the stable tag it compares with`);
  for (const apiName of ["hydrate", "resolveAddress", "bindSearch"]) {
    assert.ok(unreleasedNotes.includes(`${apiName}(`), `${unreleasedNotesPath} misses ${apiName}()`);
  }
  for (const [file, content] of unreleasedReaders) {
    assert.ok(content.includes("releases/unreleased.md"), `${file} must point to ${unreleasedNotesPath}`);
  }
} else {
  assert.equal(unreleasedNotes, null, `${unreleasedNotesPath} must become the release note once main is released`);
  for (const [file, content] of unreleasedReaders) {
    assert.ok(!content.includes("releases/unreleased.md"), `${file} still points to ${unreleasedNotesPath} after the release`);
  }
}
assert.equal(packageLockData.version, packageData.version, "package lock must use the release version");
assert.equal(packageLockData.packages[""].version, packageData.version, "root lock package must use the release version");
for (const contractChange of ["layout", "snap", "placement", "flow-grid", "resizable", "exportLayout()", "localStorage", "Instrument Sans"]) {
  assert.ok(releaseNotes.includes(contractChange), `v0.4.0 release notes miss ${contractChange}`);
}
for (const patchChange of ["reference", "browser", "v0.4.0"]) {
  assert.ok(patchReleaseNotes.includes(patchChange), `v0.4.1 release notes miss ${patchChange}`);
}
for (const boundaryChange of ["v0.4.1", "docsSourceLabel()", "GitHub Release"]) {
  assert.ok(boundaryReleaseNotes.includes(boundaryChange), `v0.4.2 release notes miss ${boundaryChange}`);
}
for (const previousChange of ["minimum", "rowHeight", "startBlock", "BLOCKS_GRID_TOO_SMALL", "regular", "block.menu(name, options)", "layout", "grid", "Migration"]) {
  assert.ok(previousReleaseNotes.includes(previousChange), `v0.5.0 release notes miss ${previousChange}`);
}
for (const minorChange of ["pin", "pinnedStaysVisible", "dockPosition", "summary", "reset()", "version: 1", "Migration"]) {
  assert.ok(minorReleaseNotes.includes(minorChange), `v0.6.0 release notes miss ${minorChange}`);
}
for (const patchChange061 of ["saveBaseline()", "reset()", "Migration"]) {
  assert.ok(patchReleaseNotes061.includes(patchChange061), `v0.6.1 release notes miss ${patchChange061}`);
}
for (const currentChange of ["hydrate(", "resolveAddress(", "bindSearch(", "block(id)", "destroy()", "error.code", "onIssue", "BLOCKS_STORAGE_", "Migration"]) {
  assert.ok(currentReleaseNotes.includes(currentChange), `v0.7.0 release notes miss ${currentChange}`);
}
for (const [page, html] of [["manual", manualHtml], ["reference", apiHtml]]) {
  assert.match(html, /data-docs-source-prefix/, `${page} must visibly identify its current source line`);
}

const documentedApi = [
  "createBlocksSystem", "blockDefaults", "attach", "hydrate", "setGrid", "compact", "columns", "rows",
  "layout", "draggable", "resizable", "variant", "variants", "colorArray", "colorVariation",
  "inversionVariation", "add", "exportLayout", "restoreLayout", "registerAdapter", "resolveAddress",
  "bindSearch", "menu", "span", "place", "minimized", "color", "blocks:resize"
];
for (const apiName of documentedApi) {
  assert.ok(readme.includes(apiName), `README.md misses ${apiName}`);
  assert.ok(readmeNl.includes(apiName), `README_NL.md misses ${apiName}`);
}
for (const [file, content] of [["README.md", readme], ["README_NL.md", readmeNl]]) {
  assert.match(content, /import \{ createBlocksSystem \}/, `${file} must show the configurable factory`);
  assert.doesNotMatch(content, /const\s+(?!block)[A-Za-z_$][\w$]*\s*=\s*blocks(?:\.system)?\.add\(/, `${file} must prefix returned controllers with block`);
  assert.match(content, /\[Home\]\(https:\/\/seb-prjcts-be\.github\.io\/blocks\.system\/\)/, `${file} must link to the public homepage`);
  assert.match(content, /block(?:Canvas|Canvas)\.place\(3, 1\)/, `${file} sequential Start and Middle snippets must not overlap`);
}
assert.doesNotMatch(readmeNl, /\b(?:DOM-)?node\b/i, "README_NL beginnerstaal must say object or element instead of node");

assert.equal(packageData.types, "./blocks.system.d.ts", "package metadata must expose declarations");
assert.ok(packageData.files.includes("blocks.system.d.ts"), "package files must include declarations");
assert.equal(packageData.private, true, "the package must remain private because npm is not its distribution channel");
assert.match(developmentGuide, /`private`: true[\s\S]*niet via npm publiceren/i, "development docs must explain the private npm boundary");
assert.match(developmentGuide, /GitHub-release-tag[\s\S]*jsDelivr/i, "development docs must name the public tag-and-CDN distribution channel");
assert.match(packageData.scripts.test, /node tests\/browser-harness\.mjs/, "the core gate must prove that browser runtime and console errors are observable");
assert.match(packageData.scripts.test, /node tests\/menu-copy\.mjs/, "the core gate must keep the block content copy action under real-browser coverage");
assert.equal(packageData.scripts["test:presentation"], "node tests/site-presentation.mjs", "presentation locks must remain available outside the core gate");
for (const declaration of ["BlocksSystem", "BlockController", "BlocksLayout", "BlocksReorderDetail", "BlocksResizeDetail", "BlocksChangeDetail", "createBlocksSystem"]) {
  assert.ok(declarations.includes(declaration), `blocks.system.d.ts misses ${declaration}`);
}
assert.match(declarations, /readonly columns:\s*number;[\s\S]*readonly rows:\s*number;/, "grid dimensions must stay read-only in TypeScript");
assert.doesNotMatch(declarations, /\bmargin\??\s*:/, "margin must remain ordinary consumer CSS, not a library setting");

const aliasTargets = {
  "manual.html": "start",
  "system.html": "start",
  "guide.html": "start",
  "guide-blocks.html": "content",
  "guide-finish.html": "next",
  "about.html": "next"
};
for (const [file, anchor] of Object.entries(aliasTargets)) {
  const alias = pageHtml[`docs/${file}`];
  assert.match(alias, /rel="canonical" href="\.\/"/, `${file} must declare /docs/ canonical`);
  assert.ok(alias.includes(`location.replace(new URL("./#${anchor}"`), `${file} must replace history with #${anchor}`);
  assert.ok(alias.includes(`href="./#${anchor}"`), `${file} must retain a no-script link`);
}
const navigationPages = [
  ["home", homeHtml, "home"],
  ["manual", manualHtml, "manual"],
  ["reference", apiHtml, "reference"]
];
for (const [page, html, currentLabel] of navigationPages) {
  const navigation = html.match(/<nav id="navbar"[\s\S]*?<\/nav>/)?.[0] || "";
  const links = [...navigation.matchAll(/<li><a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
    .map((match) => ({ href: match[1], label: match[2], current: /aria-current="page"/.test(match[0]) }));
  assert.ok(navigation, `${page} must expose the shared navigation`);
  assert.deepEqual(links.map(({ label }) => label), ["home", "manual", "reference", "source"], `${page} must keep the shared menu order`);
  assert.equal(links.some(({ href }) => href.includes("#")), false, `${page} main navigation must not use fragments`);
  assert.deepEqual(links.filter(({ current }) => current).map(({ label }) => label), currentLabel ? [currentLabel] : [], `${page} must expose its real current page`);
  assert.equal((html.match(/<nav\b/g) || []).length, 1, `${page} must expose one navigation landmark`);
}
for (const [page, html, label] of [["manual", manualHtml, "manual"], ["reference", apiHtml, "reference"]]) {
  assert.match(html, /<a class="skip-link" href="#main-content">skip to /, `${page} must expose a keyboard skiplink`);
  assert.match(html, /<main id="main-content"[^>]*tabindex="-1"/, `${page} must expose a focusable skiplink target`);
  assert.match(html, new RegExp(`skip to ${label}`), `${page} skiplink must name its destination`);
}
const styleVersions = new Set(Object.entries(pageHtml)
  .filter(([page]) => page === "index.html" || page === "docs/index.html" || page === "docs/api.html")
  .flatMap(([, html]) => [...html.matchAll(/<link rel="stylesheet" href="(?:[^"]*\/)?style\.css\?v=([\d.]+)"/g)].map((match) => match[1])));
assert.deepEqual([...styleVersions], ["0.2.20260817"], "one consumer stylesheet must use one cache version across all pages");
for (const [page, html] of [["home", homeHtml], ["manual", manualHtml], ["reference", apiHtml]]) {
  assert.match(html, /class="nav-hamburger"[^>]*aria-controls="primary-navigation"/, `${page} hamburger must identify its navigation`);
  assert.match(html, /id="primary-navigation" class="nav-links"/, `${page} navigation must expose the controlled id`);
}

const retiredAssets = [
  "demo.mjs", "docs/board.mjs", "docs/board.css", "docs/system.mjs", "docs/system.css",
  "docs/examples.mjs", "docs/examples.css", "docs/nav.mjs", "docs/home.css", "docs/manual.css",
  "docs/reference.css", "docs/examples.html", "docs/references/micrographic-drag-snap-reference.png"
];
for (const file of retiredAssets) {
  await assert.rejects(access(resolve(root, file)), { code: "ENOENT" }, `${file} must remain retired`);
}

assert.equal(docsContent.schema, "blocks.system/docs-content@3", "docs content must publish its schema");
assert.deepEqual(Object.keys(docsContent), ["schema", "home", "manual", "reference"], "docs content must expose canonical sections only");
const sectionModules = { home: "docs/home.mjs", manual: "docs/manual.mjs", reference: "docs/reference.mjs" };
for (const [sectionName, moduleName] of Object.entries(sectionModules)) {
  const section = docsContent[sectionName];
  const source = sectionName === "reference" ? siteDemos[moduleName] + "\n" + referenceSectionsSource : siteDemos[moduleName];
  assert.match(siteDemos[moduleName], new RegExp(`loadDocsContent\\("${sectionName}"`), `${moduleName} must load canonical ${sectionName} content`);
  for (const [id, block] of Object.entries(section)) {
    assert.equal(typeof block.title, "string", `${sectionName}.${id} needs a visible title`);
    assert.ok(block.title.length > 0, `${sectionName}.${id} title must not be empty`);
    assert.ok(source.includes(`"${id}"`), `${moduleName} misses content block ${id}`);
  }
}
const docsContentKeys = new Set();
JSON.stringify(docsContent, (key, value) => {
  if (key) docsContentKeys.add(key);
  return value;
});
for (const forbiddenKey of ["adapter", "anchor", "class", "className", "defaults", "html", "lifecycle", "minimized", "renderer", "variant"]) {
  assert.equal(docsContentKeys.has(forbiddenKey), false, `docs content must not own ${forbiddenKey}`);
}
assert.deepEqual(docsContent.manual["manual-start-a"].layout, { place: [3, 4], span: [4, 1] }, "manual CDN step must be four columns wide and aligned right");
assert.deepEqual(docsContent.manual["manual-start-a"].code, [
  `${DOCS_RELEASE.stableCdnBase}/blocks.system.css`,
  `${DOCS_RELEASE.stableCdnBase}/blocks.system.mjs`
], "manual CDN step must show both real tagged release URLs");
assert.deepEqual(docsContent.manual["manual-start-div"].layout, { place: [1, 5], span: [2, 1] }, "manual DIV step must own its requested proportions");
assert.deepEqual(docsContent.manual["manual-start-blocks"].layout, { place: [1, 6], span: [2, 1] }, "manual BLOCKS step must own its requested proportions");
assert.deepEqual(docsContent.manual["manual-start-grid"].layout, { place: [1, 7], span: [2, 1] }, "manual GRID step must own its requested proportions");
assert.deepEqual(docsContent.manual["manual-start-b"].layout, { place: [3, 5], span: [4, 4] }, "manual setup code must align with the four visual setup steps");
assert.deepEqual(docsContent.manual["manual-finish"].layout, { place: [1, 10], span: [5, 2] }, "manual 02 statement must be five columns wide");
for (const [name, row] of [["html", 12], ["object", 14]]) {
  assert.deepEqual(docsContent.manual[`manual-content-${name}-intro`].layout, { place: [1, row], span: [1, 2] }, `manual ${name} intro must be 1×2`);
  assert.deepEqual(docsContent.manual[`manual-content-${name}-code`].layout, { place: [2, row], span: [2, 2] }, `manual ${name} code must be 2×2`);
  assert.deepEqual(docsContent.manual[`manual-content-${name}`].layout, { place: [4, row], span: [3, 2] }, `manual ${name} result must be 3×2`);
}
assert.deepEqual(docsContent.manual["manual-content-factory-intro"].layout, { place: [1, 16], span: [1, 2] }, "manual factory intro must be 1×2");
assert.deepEqual(docsContent.manual["manual-content-factory-code"].layout, { place: [2, 16], span: [3, 2] }, "manual factory code must be 3×2");
assert.deepEqual(docsContent.manual["manual-content-factory"].layout, { place: [5, 16], span: [2, 2] }, "manual factory result must be 2×2");
assert.deepEqual(docsContent.manual["manual-content-waves-intro"].layout, { place: [1, 18], span: [1, 2] }, "manual ASCII intro must be 1×2 after factory");
assert.deepEqual([
  docsContent.manual["manual-content-html-intro"].title,
  docsContent.manual["manual-content-object-intro"].title,
  docsContent.manual["manual-content-factory-intro"].title,
  docsContent.manual["manual-content-waves-intro"].title
], ["HTML", "image", "interactive", "library"], "manual content examples must use four human-readable titles");
assert.deepEqual(docsContent.manual["manual-content-waves-code"].layout, { place: [2, 18], span: [3, 2] }, "manual ASCII settings must be 3×2 after factory");
assert.deepEqual(docsContent.manual["manual-content-waves"].layout, { place: [5, 18], span: [2, 2] }, "manual ASCII result must be 2×2 after factory");
assert.doesNotMatch(docsContent.manual["manual-content-waves-code"].code.join("\n"), /VanillaWaves\.register|create\(|update\(|sampler\.sample/, "visible ASCII code must leave renderer internals in the separate module");
assert.match(docsContent.manual["manual-content-waves-code"].code.join("\n"), /dataset[\s\S]*wv[\s\S]*cols[\s\S]*rows[\s\S]*chars[\s\S]*blocks\.add[\s\S]*VanillaWaves\.init/, "visible ASCII code must show only the live element and block settings");
const jsonLayoutIds = new Set([
  "manual-play-prompt", "manual-reset-block",
  "manual-start-a", "manual-start-div", "manual-start-blocks", "manual-start-grid", "manual-start-b", "manual-finish",
  "manual-content-html-intro", "manual-content-html-code", "manual-content-html",
  "manual-content-object-intro", "manual-content-object-code", "manual-content-object",
  "manual-content-factory-intro", "manual-content-factory-code", "manual-content-factory",
  "manual-content-waves-intro", "manual-content-waves-code", "manual-content-waves",
  "manual-menu", "manual-menu-code", "manual-layout",
  "manual-drag", "manual-drag-code",
  "manual-drag-fixed-1", "manual-drag-fixed-2", "manual-drag-fixed-3", "manual-drag-fixed-4", "manual-drag-fixed-5",
  "manual-drag-movable", "manual-drag-locked", "manual-base-colors", "manual-base-colors-code", "manual-appearance", "manual-appearance-code",
  "manual-colors", "manual-colors-code", "manual-random", "manual-random-code", "manual-random-action"
]);
assert.deepEqual(docsContent.manual["manual-play-prompt"].layout, { place: [6, 1], span: [1, 1] }, "the play prompt must occupy cell 6,1");
assert.deepEqual(docsContent.manual["manual-reset-block"].layout, { place: [6, 2], span: [1, 1] }, "the reset block must occupy cell 6,2");
assert.match(siteDemos["docs/manual.mjs"], /function resetManual\(\)[\s\S]*window\.location\.reload\(\)[\s\S]*button\.addEventListener\("click", resetManual\)[\s\S]*manual-reset-block/, "the reset block must use one clear reset action");
assert.doesNotMatch(manualHtml, /id="manual-reset"/, "the reset block must replace the redundant masthead reset button");
for (const [id, entry] of Object.entries(docsContent.manual)) {
  if (!jsonLayoutIds.has(id)) assert.equal("layout" in entry, false, `${id} must keep layout in composition code`);
}
assert.match(siteDemos["docs/shell.mjs"], /content\.json\?v=\d+\.\d+\.\d+/, "docs content must use a cache-busted request");
assert.match(siteDemos["docs/shell.mjs"], /Missing \$\{sectionName\} content[\s\S]*Unused \$\{sectionName\} content/, "docs loader must reject missing and unused content");
assert.match(siteDemos["docs/shell.mjs"], /function setNavigationOpen\(open/, "shared shell must own mobile navigation state");
assert.match(siteDemos["docs/shell.mjs"], /event\.key !== "Escape"/, "mobile navigation must close with Escape");

assert.equal((siteDemos["docs/home.mjs"].match(/createBlocksSystem\(/g) || []).length, 1, "home must use one system");
assert.equal((siteDemos["docs/home.mjs"].match(/blocks\.add\(/g) || []).length, 3, "home must contain three functional blocks");
assert.equal((siteDemos["docs/manual.mjs"].match(/createBlocksSystem\(/g) || []).length, 1, "manual must use one real library field");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /manual-layout-sandbox|sandboxBlocks|dragSpecimen/, "lesson 04 must not create a nested mini-app");
assert.match(siteDemos["docs/manual.mjs"], /eli10Block\.element\.style\.setProperty\("--blocks-content-padding", "0px"\)/, "ELI10 must use the library padding hook for an edge-to-edge visual");
assert.doesNotMatch(eli10Source, /step\.code|code:\s*['"]/, "ELI10 must not show implementation snippets below its four panels");
assert.match(eli10Source, /p\.textSize\(18\)[\s\S]*step\.title\.toUpperCase\(\)/, "ELI10 step titles must remain readable at the rendered scale");
assert.match(eli10Source, /1 \/ container[\s\S]*2 \/ blocks[\s\S]*3 \/ grid[\s\S]*4 \/ block/, "ELI10 must show the same four steps as manual setup");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /lockLessonBlock|protectedBlock|manualKind/, "manual blocks must use the public library interaction without private locks");
assert.match(siteDemos["docs/manual.mjs"], /for \(const id of \["manual-start-a", "manual-start-div", "manual-start-blocks", "manual-start-grid"\]\)[\s\S]*?span: content\[id\]\.layout\.span[\s\S]*?place: content\[id\]\.layout\.place/, "manual setup steps must consume their JSON proportions");
assert.match(siteDemos["docs/manual.mjs"], /id: "manual-start-b"[\s\S]*?span: content\["manual-start-b"\]\.layout\.span[\s\S]*?place: content\["manual-start-b"\]\.layout\.place/, "manual 01b must consume its JSON proportions");
assert.match(siteDemos["docs/manual.mjs"], /id: "manual-finish"[\s\S]*?span: content\["manual-finish"\]\.layout\.span[\s\S]*?place: content\["manual-finish"\]\.layout\.place/, "manual 02 statement must consume its JSON proportions");
assert.match(siteDemos["docs/manual.mjs"], /manual-content-statement[\s\S]*?text\("strong", entry\.statement\)/, "manual 02 must render its complete sentence as one strong typographic element");
assert.match(siteDemos["docs/manual.mjs"], /introId[\s\S]*?span: content\[introId\]\.layout\.span[\s\S]*?codeId[\s\S]*?span: content\[codeId\]\.layout\.span[\s\S]*?resultId[\s\S]*?span: content\[resultId\]\.layout\.span/, "manual 02.1–02.3 must consume their three-part JSON layouts");
assert.match(siteDemos["docs/manual.mjs"], /manual-content-waves-intro[\s\S]*manual-content-waves-code[\s\S]*manual-content-waves[\s\S]*mountVanillaWavesDemo/, "manual 02.4 must mount the separate canvasless vanilla.waves specimen");
assert.match(vanillaWavesSource, /Waves\.register\("ascii"[\s\S]*helpers\.el\("pre", "wv-ascii"\)[\s\S]*helpers\.makeSampler[\s\S]*sampler\.sample/, "the separate renderer must implement the supplied ASCII content");
assert.match(vanillaWavesSource, /chars:[\s\S]*·-=\+\*#%@/, "the ASCII renderer must retain the supplied character ramp");
assert.match(vanillaWavesSource, /export function mountVanillaWavesDemo[\s\S]*Waves\.init\(host\)/, "the separate renderer must expose one explicit mount route");
assert.match(vanillaWavesSource, /helpers\.el\("pre", "wv-ascii"\)[\s\S]*MutationObserver[\s\S]*Waves\.destroy/, "the vanilla.waves renderer must use one pre element and clean up after block removal");
assert.doesNotMatch(vanillaWavesSource, /\bp5\b|<canvas>|createCanvas|new window\.p5/i, "the pure JavaScript vanilla.waves example must not depend on p5 or canvas");
assert.match(manualHtml, /vendor\/vanilla\.waves-0\.3\.1\.min\.js[\s\S]*manual\.mjs/, "manual must load the local vanilla.waves runtime before its module");
assert.deepEqual(docsContent.manual["manual-menu"].layout, { place: [1, 21], span: [2, 2] }, "manual 03 explanation must be 2×2");
assert.deepEqual(docsContent.manual["manual-menu-code"].layout, { place: [3, 21], span: [4, 2] }, "manual 03 code must be 4×2");
assert.equal(docsContent.manual["manual-menu"].title, "03 / titlebar controls", "manual 03 must use the human-facing titlebar term");
assert.match(docsContent.manual["manual-menu"].intro, /dock rail above the grid[\s\S]*API[\s\S]*menu/, "manual 03 must locate the dock and bridge to the real menu API term");
for (const id of ["manual-menu-both", "manual-menu-minimize", "manual-menu-close", "manual-menu-link"]) {
  assert.equal("eyebrow" in docsContent.manual[id], false, `${id} must not repeat the titlebar label inside its compact result`);
  assert.equal("statement" in docsContent.manual[id], false, `${id} must not repeat its title inside its compact result`);
  assert.match(docsContent.manual[id].body, /^(?:Use|Reset)/, `${id} must explain one visible titlebar action in plain language`);
}
assert.match(siteDemos["docs/manual.mjs"], /\["manual-menu-both", 1, 23[\s\S]*\["manual-menu-minimize", 4, 23[\s\S]*\["manual-menu-close", 1, 24[\s\S]*span: \[3, 1\]/, "manual 03 must keep three compact default-action examples");
assert.match(siteDemos["docs/manual.mjs"], /id: "manual-menu-link"[\s\S]*span: \[3, 1\][\s\S]*place: \[4, 24\][\s\S]*menu: \{ dock: false, copy: true \}/, "manual 03 must place the copy-content example in the fourth 3×1 cell");
assert.match(docsContent.manual["manual-menu"].intro, /copy content[\s\S]*opt-in/i, "manual 03 must explain that copy content is opt-in");
assert.match(siteDemos["docs/manual.mjs"], /manual-menu-link[\s\S]*menu:\s*\{\s*dock:\s*false,\s*copy:\s*true/, "manual 03 must render a working copy-content example");
assert.deepEqual(docsContent.manual["manual-menu-code"].code, [
  "const block = blocks.add(content, {",
  '  title: "hello",',
  "  menu: { dock: true, copy: true }",
  "});",
  "",
  "block.dock(true);",
  "block.dock(false);",
  "block.remove();"
], "manual 03 must show reversible docking and the opt-in copy-content setting");
assert.deepEqual(docsContent.manual["manual-layout"].layout, { place: [1, 8], span: [2, 1] }, "size and position must be one row high under setup");
assert.equal(docsContent.manual["manual-layout"].title, "block size and position", "the setup sublesson must name the block that span and place control");
assert.equal("manual-layout-code" in docsContent.manual, false, "size and position must not duplicate setup code in a separate block");
assert.equal("manual-layout-result" in docsContent.manual, false, "setup must not show a result whose documentation-grid position obscures the example position");
assert.ok(docsContent.manual["manual-start-b"].code.includes("block.span(4, 2);"), "setup code must own the size example");
assert.ok(docsContent.manual["manual-start-b"].code.includes("block.place(1, 1);"), "setup code must own the position example");
assert.ok(docsContent.manual["manual-start-b"].code.every((line) => !line.includes("menu:")), "setup code must rely on the standard reversible dock action");
assert.deepEqual(docsContent.manual["manual-drag"].layout, { place: [1, 26], span: [2, 1] }, "manual 04 dragging explanation must be compact 2×1");
assert.deepEqual(docsContent.manual["manual-drag-code"].layout, { place: [3, 26], span: [4, 1] }, "manual 04 dragging code must be compact 4×1");
assert.deepEqual([
  docsContent.manual["manual-drag-fixed-1"].layout.place,
  docsContent.manual["manual-drag-fixed-2"].layout.place,
  docsContent.manual["manual-drag-fixed-3"].layout.place,
  docsContent.manual["manual-drag-fixed-4"].layout.place,
  docsContent.manual["manual-drag-fixed-5"].layout.place,
  docsContent.manual["manual-drag-movable"].layout.place,
  docsContent.manual["manual-drag-locked"].layout.place
], [[1, 27], [2, 27], [3, 27], [4, 27], [6, 27], [5, 28], [6, 28]], "manual 04 must keep the movable and locked blocks beside each other below the gap");
for (const id of ["manual-drag-fixed-1", "manual-drag-fixed-2", "manual-drag-fixed-3", "manual-drag-fixed-4", "manual-drag-fixed-5", "manual-drag-movable", "manual-drag-locked"]) {
  assert.deepEqual(docsContent.manual[id].layout.span, [1, 1], `${id} must remain a 1×1 puzzle piece`);
}
assert.equal(docsContent.manual["manual-drag-movable"].title, "block", "manual 04 must restore the draggable puzzle block");
assert.equal(docsContent.manual["manual-drag-locked"].title, "I'm not draggable!", "manual 04 must name its only drag exception clearly");
assert.deepEqual(docsContent.manual["manual-drag-code"].code, ["const blocks = createBlocksSystem({ layout: \"fixed-grid\" });", "blocks.add(\"block\");", "blocks.add(\"I'm not draggable!\", {", "  draggable: false", "});"], "manual 04 must choose fixed-grid once and contrast the default draggable block with its sole exception");
assert.equal("manual-compact" in docsContent.manual, false, "compact() must stay in the API reference instead of the beginner manual");
assert.equal("manual-compact-code" in docsContent.manual, false, "the beginner manual must not carry a separate compact() code lesson");
assert.deepEqual(docsContent.manual["manual-base-colors"].layout, { place: [1, 30], span: [2, 2] }, "manual 05 base-color explanation must be 2×2");
assert.deepEqual(docsContent.manual["manual-base-colors-code"].layout, { place: [3, 30], span: [2, 2] }, "manual 05 base-color code must be 2×2 beside its explanation");
assert.deepEqual(docsContent.manual["manual-base-colors-code"].code, [
  "#blocks-field {",
  "  --blocks-field-color: #e7e6e0;",
  "  --blocks-paper-color: #efeee8;",
  "  --blocks-ink-color: #000;",
  "  --blocks-text-color: #14140f;",
  "}"
], "manual 05 must show all four public base-color variables on the container");
assert.deepEqual(docsContent.manual["manual-appearance"].layout, { place: [1, 33], span: [2, 1] }, "manual 06 explanation must be compact 2×1");
assert.deepEqual(docsContent.manual["manual-appearance-code"].layout, { place: [3, 33], span: [4, 1] }, "manual 06 code must be compact 4×1 beside its explanation");
assert.deepEqual(docsContent.manual["manual-colors"].layout, { place: [1, 37], span: [2, 2] }, "manual 07 explanation must be 2×2");
assert.deepEqual(docsContent.manual["manual-colors-code"].layout, { place: [3, 37], span: [4, 2] }, "manual 07 code must be 4×2 beside its explanation");
assert.ok(docsContent.manual["manual-colors-code"].code.includes('const colors = ["cyan", "magenta", "yellow"];'), "manual 07 must define the three demonstrated colors");
assert.ok(docsContent.manual["manual-colors-code"].code.some((line) => line.trim() === "block.color = color;"), "manual 07 must apply each defined color to its block");
assert.deepEqual(docsContent.manual["manual-random"].layout, { place: [1, 42], span: [2, 2] }, "manual 08 explanation must be 2×2");
assert.deepEqual(docsContent.manual["manual-random-code"].layout, { place: [3, 42], span: [3, 2] }, "manual 08 code must be 3×2 beside its explanation");
assert.deepEqual(docsContent.manual["manual-random-action"].layout, { place: [6, 42], span: [1, 2] }, "manual 08 rerun action must occupy the freed sixth column");
assert.equal(docsContent.manual["manual-random-action"].action, "random", "manual 07 action must describe a fresh random draw");
assert.deepEqual(docsContent.manual["manual-random-action"].fields, [
  { name: "colorVariation", label: "colorVariation", min: 0, max: 1, step: 0.1, value: 0.5 },
  { name: "inversionVariation", label: "colorInverse", min: 0, max: 1, step: 0.1, value: 0.5 }
], "manual 07 must expose both chance parameters through the same control shape");
assert.deepEqual(docsContent.manual["manual-random-code"].code, [
  'blocks.variant = "random";',
  'blocks.colorArray = ["cyan", "magenta", "yellow"];',
  "",
  "blocks.colorVariation = 0.5;",
  "blocks.inversionVariation = 0.5;",
  "",
  "for (let index = 0; index < 12; index += 1) {",
  '  blocks.add("your content");',
  "}"
], "manual 07 must show one complete settings-to-results route");
for (const id of [
  "manual-random-color-0", "manual-random-color-50", "manual-random-color-100",
  "manual-random-inverse-0", "manual-random-inverse-50", "manual-random-inverse-100",
  "manual-random-combined", "manual-random-combined-code"
]) assert.equal(id in docsContent.manual, false, `manual 07 must not duplicate its adjustable settings in ${id}`);
for (const id of Array.from({ length: 12 }, (_, index) => `manual-random-mix-${index + 1}`)) {
  assert.equal("statement" in docsContent.manual[id], false, `${id} must remain a typographic result`);
}
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /const samples|sampleIndex|random:\s*\(\)/, "manual 07 must use the real default random source");
assert.match(siteDemos["docs/manual.mjs"], /manual-random-control[\s\S]*colorVariation[\s\S]*inversionVariation/, "manual 07 must render both parameters in one control block");
assert.match(siteDemos["docs/manual.mjs"], /function randomizeChanceSettings[\s\S]*Math\.random[\s\S]*rerollChanceResults/, "manual 07 random action must choose and display new slider settings");
assert.match(siteDemos["docs/manual.mjs"], /useSystemVariant[\s\S]*delete options\.variant/, "chance results must inherit the configured random system variant");
assert.match(siteDemos["docs/manual.mjs"], /function addChanceResult[\s\S]*title: ""/, "all twelve chance results must keep an empty visible titlebar");
assert.match(siteDemos["docs/manual.mjs"], /id: "manual-random-action", title: ""/, "manual 08 action block must keep an empty visible titlebar");
assert.match(siteDemos["docs/manual.mjs"], /function titlebarTitle\(title\)[\s\S]*\\b\(\?:code\|result\)\\b[\s\S]*title: titlebarTitle\(title\)/, "manual titlebars must hide code and result labels centrally");
assert.match(siteDemos["docs/manual.mjs"], /manual-random-trigger[\s\S]*rerollChanceResults/, "manual 07 must expose a button that reruns the chance code");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /🎲|Re-roll Randomness/, "manual 07 must not use decorative AI-style casino copy");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /manual-contract|exact contract →|function contract\(/, "manual must not render exact-contract separator rows");
assert.match(siteDemos["docs/manual.mjs"], /manual-chapter-heading/, "manual chapters must expose real h2 headings for assistive navigation");
assert.deepEqual(docsContent.manual["manual-next"], {
  title: "09 / unblocked",
  statement: "So, the blocks are unblocked now."
}, "manual 09 must end with one dry Swiss punchline and no example navigation");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /function next\(|manual-next-links/, "manual 08 must not retain the old examples-link renderer");
assert.match(siteDemos["docs/manual.mjs"], /manual-next[\s\S]*blockContent: overviewText\(content\["manual-next"\]\)/, "manual 08 must use the same large neutral statement architecture as chapter 02");
assert.doesNotMatch(siteDemos["docs/manual.mjs"], /ResizeObserver|MutationObserver|registerAdapter|document\.createElement\("video"\)/, "advanced lifecycle examples must stay outside the beginner route");
for (const anchor of ["eli10", "start", "content", "menu", "dragging", "base-colors", "appearance", "colors", "chance", "next"]) {
  assert.ok(siteDemos["docs/manual.mjs"].includes('"' + anchor + '"'), "manual misses #" + anchor);
}
const manualCopy = JSON.stringify(docsContent.manual).toLowerCase();
assert.doesNotMatch(manualCopy, /same object/, "manual copy must speak about the reader's content, not its own test fixture");
assert.ok((manualCopy.match(/\byour\b/g) || []).length >= 10, "manual copy must address the reader without repeating generic filler inside chance specimens");
for (const anchor of [
  "exports", "options", "container", "system-methods", "grid", "system-state", "blocks", "add-options",
  "block-layout", "block-methods", "content", "titlebar-controls", "dragging", "reorder-event",
  "appearance", "colors", "chance", "block-controller", "adapters", "adapter-methods", "field-dom", "css-hooks", "storage", "errors"
]) {
  assert.ok(referenceSectionsSource.includes('"' + anchor + '"'), "reference sections miss #" + anchor);
}

const referenceOrder = [
  "reference-system-create", "reference-container", "reference-grid", "reference-block-create",
  "reference-block-layout", "reference-content", "reference-titlebar", "reference-dragging",
  "reference-appearance", "reference-color", "reference-chance", "reference-block-controller",
  "reference-definition-create", "reference-adapter-methods", "reference-field-signals", "reference-storage", "reference-system-errors"
];
assert.deepEqual(Object.keys(docsContent.reference), referenceOrder, "reference content must follow the manual's educational sequence");
assert.ok(referenceOrder.every((id, index) => index === 0 || referenceSectionsSource.indexOf('"' + referenceOrder[index - 1] + '"') < referenceSectionsSource.indexOf('"' + id + '"')), "reference section topology must preserve the educational sequence");

const serializedReference = JSON.stringify(docsContent.reference);
for (const apiName of [
  "createBlocksSystem(options?)", "system", "attach(target)", "hydrate(target?, options?)", "setGrid(columns, rows)", "compact()", "fitHeight()",
  "columns", "rows", "layout", "draggable", "resizable", "labels", "colorArray", "colorVariation", "inversionVariation",
  "add(content, options?)", "menu(name, options?)", "span(columns, rows)", "place(column, row)",
  "exportLayout()", "restoreLayout(layout)", "registerAdapter(id, adapter, options?)", "mount(id, target, overrides?)",
  "unmount(target)", "address(id)", "resolveAddress(url?, options?)", "bindSearch(input, options?)", "blocks:reorder", "blocks:resize", "blocks:change"
]) {
  assert.ok(serializedReference.includes(apiName), `reference misses ${apiName}`);
}
assert.match(serializedReference, /columns[\s\S]*readonly number[\s\S]*rows[\s\S]*setGrid\(\) minimum[\s\S]*shrinks back/i, "reference must explain readable, content-driven grid dimensions");
assert.match(serializedReference, /Do not call element\.remove\(\); use remove\(\)/, "reference must prevent direct DOM removal that leaves a stale layout");
assert.match(serializedReference, /layout[\s\S]*free \| fixed-grid \| flow-grid[\s\S]*cannot change[\s\S]*compact\(\)[\s\S]*fixed grid/i, "reference must explain the single immutable layout contract");
assert.match(serializedReference, /Both grid layouts reduce a minimized block to one row and release the rest[\s\S]*Fixed-grid leaves its address empty until an explicit compact\(\)/i, "reference must explain empty rows and minimized ordering without implicit compaction");
assert.match(serializedReference, /Never pass untrusted text as HTML[\s\S]*textContent/i, "reference must warn about trusted string HTML");

const typedReferenceRows = Object.values(docsContent.reference).flatMap((entry) => entry.rows || []);
for (const row of typedReferenceRows) {
  assert.match(row.cells[0], /^(?:method|property|event|option|content|hook|filter|adapter|lifecycle|override) · /, `reference row must name its contract kind: ${row.cells[0]}`);
}
assert.match(docsContent.reference["reference-system-create"].code.join("\n"), /createBlocksSystem\(\{[\s\S]*catalogUrl[\s\S]*random[\s\S]*layout[\s\S]*draggable[\s\S]*resizable[\s\S]*font[\s\S]*labels[\s\S]*variant[\s\S]*colorArray[\s\S]*colorVariation[\s\S]*inversionVariation[\s\S]*blockDefaults[\s\S]*blocks/, "createBlocksSystem(options?) must show every supported option beside the call");
assert.match(docsContent.reference["reference-block-create"].code.join("\n"), /blocks\.add\(content, \{[\s\S]*id[\s\S]*title[\s\S]*menu[\s\S]*variant[\s\S]*minimized/, "add(content, options?) must show every supported option beside the call");
assert.match(docsContent.reference["reference-titlebar"].code.join("\n"), /block\.menu\("hello", \{[\s\S]*minimize[\s\S]*close/, "menu(name, options?) must show its complete options object");
assert.match(docsContent.reference["reference-block-controller"].code.join("\n"), /block\.describe\(\{[\s\S]*url/, "describe(options?) must show its complete options object");
const definitionContracts = JSON.stringify(docsContent.reference["reference-definition-create"]);
for (const key of ["options.replace", "filters.query", "filters.adapter", "filters.medium", "filters.category"]) {
  assert.ok(definitionContracts.includes(key), `reference must spell out ${key} beside its optional object`);
}
assert.match(JSON.stringify(docsContent.reference["reference-adapter-methods"]), /override · overrides[\s\S]*adapter-specific[\s\S]*definition\.defaults/i, "adapter overrides must state why their keys cannot be exhaustively listed");

const mainCdnBase = DOCS_RELEASE.stableCdnBase;
const manualStartContent = JSON.stringify([docsContent.manual["manual-start-a"], docsContent.manual["manual-start-b"]]);
assert.ok(manualStartContent.includes(mainCdnBase), "manual installation snippets must use the immutable stable ref");
assert.match(siteDemos["docs/shell.mjs"], /docsSourceLabel\(\)/, "the shared shell must render canonical source metadata");
assert.doesNotMatch(apiHtml, /main · unreleased/, "the released reference must identify the immutable v0.7.0 source");
assert.deepEqual(packageData.exports["."], {
  types: "./blocks.system.d.ts",
  default: "./blocks.system.mjs"
}, "the root package export must resolve runtime and declarations together");
assert.deepEqual(packageData.exports["./min"], {
  types: "./blocks.system.d.ts",
  default: "./blocks.system.min.mjs"
}, "the minified package export must resolve the same declarations");
assert.equal(packageData.exports["./style"], "./blocks.system.css", "the stylesheet package export must remain stable");
assert.deepEqual(
  ["manual-start-a", "manual-start-div", "manual-start-blocks", "manual-start-grid"].map((id) => [docsContent.manual[id].title, docsContent.manual[id].body]),
  [
    ["01 / set up the CDN", "Start by loading the latest release. The CDN brings the library's stylesheet and JavaScript module into your page."],
    ["div", "Add an empty div to your HTML. This is the field where the blocks will appear."],
    ["blocks", "Create the system and attach it to that div. From then on, blocks controls the field."],
    ["grid", "Set the field to a 4 × 4 grid before adding content. That gives you four columns and four rows."]
  ],
  "manual setup must follow the code in four focused steps"
);
assert.ok(docsContent.manual["manual-start-b"].code.includes(`<link rel="stylesheet" href="${mainCdnBase}/blocks.system.css">`), "manual must load the tagged stylesheet");
assert.ok(docsContent.manual["manual-start-b"].code.includes(`import { createBlocksSystem } from "${mainCdnBase}/blocks.system.mjs";`), "manual must load the tagged module");
assert.equal(docsContent.manual["manual-start-b"].title, "setup code", "manual setup code must have its explicit title");
for (const entry of Object.values(docsContent.manual)) {
  assert.doesNotMatch(entry.title, /^\d+(?:[a-z]|\.\d+)\s*\//, `manual sublesson title must not carry temporary numbering: ${entry.title}`);
}
assert.ok(docsContent.manual["manual-start-b"].code.includes("blocks.setGrid(4, 4);"), "manual must create the requested four-by-four example grid");
assert.ok(docsContent.manual["manual-content-html-code"].code.includes("    <strong>Structure makes movement visible.</strong>"), "02.1 HTML code must create the text shown in its result");
assert.ok(docsContent.manual["manual-content-object-code"].code.some((line) => line.includes("./img/skatepark.jpg")), "02 object code must use the simple skatepark filename shown in its result");
assert.doesNotMatch(docsContent.manual["manual-content-object-code"].code.join("\n"), /image\.alt|figcaption|caption/i, "02 object code must stay focused on adding the image object");
assert.equal("caption" in docsContent.manual["manual-content-object"], false, "02 object result must not retain a caption omitted by its code");
assert.ok(docsContent.manual["manual-content-factory-code"].code.some((line) => line.includes("structure") && line.includes("contrast")), "02 factory code must define the states shown in its result");
assert.ok(docsContent.manual["manual-content-factory-code"].code.some((line) => line.includes("addEventListener")), "02 factory code must create the interaction shown in its result");
const manualCopyWithoutCode = Object.values(docsContent.manual).map(({ code, ...entry }) => entry);
assert.doesNotMatch(JSON.stringify(manualCopyWithoutCode), /\b(?:DOM node|Node|node)\b/, "beginner prose must say object instead of node while code may retain real API parameter names");
assert.doesNotMatch(JSON.stringify(Object.values(docsContent.manual)), /"contract"/, "manual content must not retain unused legacy contract links");

const definitionReference = JSON.stringify(docsContent.reference["reference-definition-create"]);
assert.match(definitionReference, /filters\.query[\s\S]*adapter/, "reference query search must name adapter among its searchable fields");
const adapterReference = JSON.stringify(docsContent.reference["reference-adapter-methods"]);
assert.match(adapterReference, /mount\(context\)[\s\S]*block, host, settings and adapter/i, "reference must describe the full mount context");
assert.match(adapterReference, /snippet\(context\)[\s\S]*block and settings only/i, "reference must distinguish the smaller snippet context");
for (const token of ["--blocks-gap", "--blocks-field-color", "--blocks-paper-color", "--blocks-ink-color", "--blocks-text-color", "--blocks-font-family", "--blocks-content-padding"]) {
  assert.ok(JSON.stringify(docsContent.reference["reference-field-signals"]).includes(token), `reference CSS hooks miss ${token}`);
}
assert.doesNotMatch(pageHtml["docs/reference-fallback.html"], /data-reference-(?:column|aspect)="undefined"/, "reference fallback must not emit undefined legacy metadata");
assert.match(eli10Source, /container[\s\S]*blocks[\s\S]*grid[\s\S]*block/i, "ELI10 source comment must describe all four teaching steps");

assert.doesNotMatch(libraryCss, /\.(?:home|manual|reference)-/, "library CSS must not own docs composition");
assert.doesNotMatch(libraryCss, /\b(?:animation|transition)\s*:/, "base CSS must remain separate from motion");
assert.doesNotMatch(libraryCss, /data-block-variant="(?:red|green|blue|cyan|magenta|yellow)"/, "library CSS must not own an RGB or CMY palette");
assert.match(libraryCss, /\.blocks-system-object:hover,\s*[^\{]+\{[^}]*outline:\s*3px solid var\(--blocks-ink-color\);[^}]*outline-offset:\s*0;/, "hover must strengthen every block with the same exterior black frame");
assert.match(libraryCss, /\[data-layout="flow-grid"\]\s*\{[^}]*grid-auto-flow:\s*row;/, "flow-grid must preserve DOM order without dense backfilling");
assert.match(libraryCss, /\[data-layout="fixed-grid"\], \[data-layout="flow-grid"\]\)[^\{]+\[data-block-minimized="true"\]\s*\{[^}]*grid-row:\s*var\(--block-row, auto\) \/ span 1;/, "minimized grid blocks must release their extra rows in both grid layouts");
assert.match(libraryCss, /\.blocks-system-resize--inline\s*\{[^}]*cursor:\s*ew-resize;/, "flow blocks must expose a horizontal resize line");
assert.match(libraryCss, /\.blocks-system-resize--block\s*\{[^}]*cursor:\s*ns-resize;/, "flow blocks must expose a vertical resize line");
assert.match(libraryCss, /\.blocks-system-object\s*\{[^}]*border:\s*1px solid var\(--blocks-ink-color\);/, "every block must keep one thin black boundary independent of its appearance");
assert.match(libraryCss, /\.blocks-system-menu\s*\{[^}]*border-bottom:\s*1px solid var\(--blocks-ink-color\);[^}]*background:\s*var\(--block-color\);/, "block color must remain inside a black-bounded titlebar");
assert.match(libraryCss, /\[data-block-variant="inverse"\]\s*\{[^}]*--block-paper-color:\s*var\(--blocks-ink-color\);[^}]*--block-content-color:\s*var\(--blocks-paper-color\);/, "inverse must extend its monochrome treatment through the content surface");
assert.match(docsContent.manual["manual-colors"].intro, /fills its titlebar[\s\S]*black border[\s\S]*black hover frame[\s\S]*inverse/i, "manual color guidance must match the titlebar-only standard and full inverse content");
assert.match(librarySource, /publish\("blocks:reorder"/, "core must expose reorder events");
assert.match(librarySource, /publish\("blocks:resize"/, "core must expose resize events");
assert.match(librarySource, /surface\.dispatchEvent\(new CustomEvent\(name, \{ detail \}\)\)/, "every field event must leave through one publish()");
assert.match(siteCss, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*scroll-behavior:\s*auto/, "site motion must respect reduced motion");

const pureBlockColor = /(?:#(?:ff0000|00ff00|0000ff|00ffff|ff00ff|ffff00)|rgb\(\s*(?:255\s*,\s*0\s*,\s*0|0\s*,\s*255\s*,\s*0|0\s*,\s*0\s*,\s*255|0\s*,\s*255\s*,\s*255|255\s*,\s*0\s*,\s*255|255\s*,\s*255\s*,\s*0)\s*\))/i;
for (const [owner, source] of [
  ["consumer CSS", siteCss],
  ["manual composition", siteDemos["docs/manual.mjs"]]
]) {
  assert.doesNotMatch(source, pureBlockColor, `${owner} must keep rendered content neutral`);
}

console.log(`blocks.system site structure — ok (${pages.length} pages)`);
