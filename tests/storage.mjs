import assert from "node:assert/strict";
import {
  BlocksStorageConflictError,
  createBlocksStorage,
  createHttpStorage,
  createJsonStorage
} from "../blocks.storage.mjs";
import * as minifiedStorage from "../blocks.storage.min.mjs";

function memoryDirectory(initial = {}) {
  const files = new Map(Object.entries(initial).map(([path, value]) => [path, {
    bytes: new TextEncoder().encode(value),
    modified: 1
  }]));
  const removed = [];

  function directory(prefix = "") {
    return {
      async getDirectoryHandle(name, options = {}) {
        const next = `${prefix}${name}/`;
        if (!options.create && ![...files.keys()].some((path) => path.startsWith(next))) {
          throw new DOMException(`map ontbreekt: ${next}`, "NotFoundError");
        }
        return directory(next);
      },
      async getFileHandle(name, options = {}) {
        const path = `${prefix}${name}`;
        if (!files.has(path) && !options.create) throw new DOMException(`bestand ontbreekt: ${path}`, "NotFoundError");
        if (!files.has(path)) files.set(path, { bytes: new Uint8Array(), modified: 1 });
        return {
          async getFile() {
            const current = files.get(path);
            return {
              lastModified: current.modified,
              size: current.bytes.byteLength,
              async text() { return new TextDecoder().decode(current.bytes); }
            };
          },
          async createWritable() {
            return {
              async write(value) {
                const bytes = typeof value === "string"
                  ? new TextEncoder().encode(value)
                  : new Uint8Array(value);
                files.set(path, { bytes, modified: (files.get(path)?.modified || 0) + 1 });
              },
              async close() {}
            };
          }
        };
      },
      async removeEntry(name) {
        const path = `${prefix}${name}`;
        removed.push(path);
        files.delete(path);
      }
    };
  }

  return { root: directory(), files, removed };
}

assert.throws(() => createBlocksStorage({}), /load.*commit/i, "een custom adapter moet beide contractmethoden leveren");
assert.deepEqual(
  Object.keys(minifiedStorage).sort(),
  ["BlocksStorageConflictError", "createBlocksStorage", "createHttpStorage", "createJsonStorage"],
  "de minified storage-entrypoint moet dezelfde exports houden"
);

const memory = memoryDirectory({
  "content/page.json": "{\"title\":\"contact\"}\n",
  "content/composition.json": "{\"columns\":2}\n"
});
const json = createJsonStorage({
  directory: memory.root,
  documents: {
    page: "content/page.json",
    composition: "content/composition.json"
  }
});
const loaded = await json.load(["page", "composition"]);
assert.deepEqual(loaded.documents, {
  page: { title: "contact" },
  composition: { columns: 2 }
});
assert.equal(typeof loaded.revision, "string");

const saved = await json.commit({
  revision: loaded.revision,
  documents: {
    page: { title: "contact proef" },
    composition: { columns: 3 }
  },
  assets: [{ path: "images/beheer/proef.png", file: new Blob(["beeld"], { type: "image/png" }) }]
});
assert.equal(typeof saved.revision, "string");
assert.equal(JSON.parse(new TextDecoder().decode(memory.files.get("content/page.json").bytes)).title, "contact proef");
assert.equal(new TextDecoder().decode(memory.files.get("images/beheer/proef.png").bytes), "beeld");

await assert.rejects(() => json.commit({
  revision: loaded.revision,
  documents: { page: { title: "verouderd" } }
}), BlocksStorageConflictError, "een oude revisie mag een nieuwere bron niet overschrijven");

let httpRequest = null;
const http = createHttpStorage({
  endpoint: "https://example.test/beheer.php",
  fetch: async (url, options) => {
    httpRequest = { url, options };
    return {
      ok: true,
      async json() {
        return options.body instanceof FormData
          ? { revision: "r2" }
          : { documents: { page: { title: "contact" } }, revision: "r1" };
      }
    };
  }
});
assert.equal((await http.load(["page"])).revision, "r1");
assert.equal(httpRequest.options.credentials, "same-origin");
assert.equal((await http.commit({
  revision: "r1",
  documents: { page: { title: "nieuw" } },
  assets: [{ path: "images/proef.png", file: new Blob(["beeld"]) }]
})).revision, "r2");
assert.ok(httpRequest.options.body instanceof FormData, "HTTP commit verstuurt documenten en assets multipart");

// Een document dat nog niet bestaat: standaard een vaste fout, met
// missing: "null" een leeg document dat de eerste commit aanmaakt.
const fresh = memoryDirectory({});
const strict = createJsonStorage({ directory: fresh.root, documents: { page: "content/page.json" } });
await assert.rejects(() => strict.load(["page"]), (error) => error.code === "BLOCKS_STORAGE_MISSING_DOCUMENT", "een ontbrekend document geeft standaard een vaste code");
const lenient = createJsonStorage({ directory: fresh.root, documents: { page: "content/page.json" }, missing: "null" });
const first = await lenient.load();
assert.deepEqual(first.documents, { page: null }, "met missing: \"null\" is een ontbrekend document null");
assert.equal(first.revision, "page:missing", "de revisie van een ontbrekend document is stabiel");
await lenient.commit({ revision: first.revision, documents: { page: { title: "eerste" } } });
assert.equal((await lenient.load()).documents.page.title, "eerste", "de eerste commit maakt het bestand aan");
await assert.rejects(() => lenient.commit({ revision: first.revision, documents: { page: { title: "te laat" } } }), BlocksStorageConflictError, "na de eerste commit is de lege revisie verouderd");
assert.throws(() => createJsonStorage({ directory: fresh.root, documents: { page: "p.json" }, missing: "leeg" }), (error) => error.code === "BLOCKS_STORAGE_INVALID_ARGUMENT", "missing kent alleen throw en null");

// Elke fout die de module zelf gooit, draagt een vaste code.
const codeOf = async (fn) => { try { await fn(); return null; } catch (error) { return error.code ?? "(geen code)"; } };
assert.deepEqual({
  argument: await codeOf(() => createBlocksStorage({})),
  unknown: await codeOf(() => json.load(["bestaat-niet"])),
  assetExists: await codeOf(() => json.commit({ revision: null, documents: {}, assets: [{ path: "images/beheer/proef.png", file: new Blob(["x"]) }] })),
  conflict: await codeOf(() => json.commit({ revision: "oud", documents: { page: {} } })),
  http: await codeOf(() => createHttpStorage({
    endpoint: "https://example.test/beheer.php",
    fetch: async () => ({ ok: false, status: 403, async json() { return { error: "geen toegang" }; } })
  }).load(["page"]))
}, {
  argument: "BLOCKS_STORAGE_INVALID_ARGUMENT",
  unknown: "BLOCKS_STORAGE_UNKNOWN_DOCUMENT",
  assetExists: "BLOCKS_STORAGE_ASSET_EXISTS",
  conflict: "BLOCKS_STORAGE_CONFLICT",
  http: "BLOCKS_STORAGE_HTTP"
}, "storagefouten moeten een vaste code dragen");

console.log("storagecontract in orde");
