# Design

## Context

See proposal.md (Why, What Changes) and the specs for behaviour. The current state that shapes the approach:

- **Scenes** are Fabric 7.4 `canvas.toJSON()` output. It holds Fabric's standard per-type properties plus our `customProperties` (effects from `objectEffects.ts`, `layerLocked` from `layerLock.ts`). Images are data URLs up to 2048 px, so one scene can reach several MB. The only validation today is `parseSceneFile`, which checks that `objects` is an array.
- **Open files** (`useOpenFiles`, `fileStore.ts`) keep `FileMeta` in an IndexedDB index plus one `{ canvasData }` scene per file. `FileStore` was always meant to be the seam for account saves.
- **`/api/dmbk`** forwards only allowlisted, read-only operations (`lib/dmbk/operations.ts`, `access: 'public' | 'admin'`), with the session as a bearer token. Vercel caps request and response bodies at 4.5 MB.
- **dmbk-graphql-api** already has the patterns we need:
  - a Spaces client (`src/lib/spaces/client.ts`: `presignUpload`, `putObject`, `getObject`, delete) on the shared `dmbk-io` bucket;
  - photo upload's reserve → direct PUT → finalize flow;
  - strict `$jsonSchema` collection validators installed by scripts (`scripts/chime-compositions-collection.ts`);
  - `authScopes: { signedIn: true }` mutations scoped to `context.viewer`;
  - one database per app (`photosDbName`, `loraDbName`, `soundDbName`);
  - zod 4.

## Goals / Non-Goals

**Goals:**
- One schema definition, owned by this app, that the editor validates with directly, that is published as JSON Schema, and that the API validates against. Both sides must give the same verdict.
- Scene bytes never pass through a Vercel function or the GraphQL API's request/response bodies.
- A failed or abandoned save never damages the last good save.
- The schema can grow feature by feature, with forward migrations and tests that catch drift between Fabric's output and the schema.

**Non-Goals:**
- Separate image assets (#33); keeping revision history for the person to browse; real-time conflict resolution between two tabs or devices; server-side rendering of thumbnails or summaries.

## Decisions

### 1. The schema lives in this app, as zod, and JSON Schema is the shared contract
`lib/composition/` defines each version with zod 4 (the same major version the API uses): `schema.ts` (current version plus earlier ones), `validate.ts`, `migrate.ts`, `summary.ts`, and `document.ts` (canvas + name → document). Zod 4's `z.toJSONSchema` produces `public/schemas/composition/v<N>.json`, which is checked in and served statically at a stable URL. That file is the published schema. A unit test regenerates it and fails if the checked-in copy is stale. A second test runs the fixture compositions through both the zod validator and the JSON Schema (via Ajv in dev dependencies) and expects the same verdicts.

The API vendors the JSON Schema files (`src/lib/album-artwork/schemas/v<N>.json`, refreshed by a `schema:pull:composition` script, like dmbk-photo's `schema:pull:api`) and validates finalised scenes with Ajv.
- *Alternative: a shared npm package.* More moving parts (publishing, versions) for two consumers. Rejected for now.
- *Alternative: duplicate the zod schemas in the API.* They would drift silently. Rejected.
- *Alternative: the API fetches the schema from the app at runtime.* Makes the API depend on the app being up. Rejected.

### 2. The schema lists Fabric's properties per type and drops only unknown keys
Each object type the editor creates (Textbox, Image, Path, Rect, Circle, Line, and any other the presets use) gets a strict object schema. It lists the properties Fabric 7.4's `toObject` emits for that type, plus our custom properties, each with its range taken from `EFFECT_RANGE` and the lock flag. Unknown keys are stripped (zod's default; Ajv `removeAdditional`), as composition-schema requires. Silently dropping a *real* Fabric property would change how the scene looks, so a **drift test** builds one of each type in jsdom (`test/canvasStub.ts`), serialises it and asserts that validation keeps every key. A Fabric upgrade that adds a property then fails CI instead of losing data. Effect ranges are imported from `EFFECT_RANGE` rather than copied, so a slider change updates the schema.
- *Alternative: accept any extra key (passthrough).* That lets unknown data through and makes the contract useless to a prompt-driven composer. Rejected.

### 3. The document wraps the scene and keeps `canvasData`
The document is `{ schemaVersion, name, canvasData, summary }` (composition-schema). Keeping the scene under `canvasData` means pre-change code and Load JSON… paths still find it. `migrate.ts` normalises the three earlier forms (bare scene, `{ canvasData }`, older versions) before validation. `uploadCanvas.ts` delegates `parseSceneFile` and `downloadJSON` to `lib/composition/`. The IndexedDB per-file scene stays `{ canvasData }` (internal storage; not migrated).

### 4. The summary is derived in the editor, and the API stores what it validated
`summary.ts` is a pure function of `canvasData` (the layer kind comes from the same logic as `layerLabel.ts`). It runs every time a document is written. The API does not compute summaries. On finalize it reads `name`, `schemaVersion` and `summary` out of the validated document and copies them into the Mongo record. So the record always matches a document that passed validation, and only one implementation of the summary exists. The summary's own shape is part of the JSON Schema, so it is checked too.

### 5. Upload: reserve → direct PUT → finalize, with one object per revision
The API mutations (all `signedIn`, owner-scoped; full contract in the API change):
1. `dmbkAlbumArtworkReserveCompositionSave({ id?, name, byteSize, thumbnailByteSize, thumbnailType })`. Without `id`, this is Save as…: the API creates a `pending` record owned by the viewer. With `id`, this is Save: the API checks ownership (not owned or missing → `NOT_FOUND`, and the app falls back to Save as…). It allocates a new `revision` (a UUID), records it as the record's `pendingRevision`, and returns presigned PUT URLs for `album-artwork/compositions/<id>/<revision>.json` (`application/json`, private) and `…/<revision>.webp|.jpg` (the thumbnail). `byteSize` is capped (25 MB) before anything is created.
2. The browser PUTs both objects straight to Spaces.
3. `dmbkAlbumArtworkFinalizeCompositionSave({ id, revision })` accepts only the record's current `pendingRevision`; an older one fails as superseded. It reads the object back and checks the size cap, then parses it, validates it against the vendored schema for its `schemaVersion`, and checks that the thumbnail exists and is WebP. If all of that passes, it points the record at the new keys (`sceneKey`, `thumbnailKey`, `byteSize`, `name`, `schemaVersion`, `summary`, `updatedAt`, `status: ready`) and deletes the previous revision's objects. On failure it deletes the new objects, clears `pendingRevision`, and leaves the record's current revision untouched. That gives the "failed Save leaves the composition as it was" rule. A Save as… whose first finalize fails is deleted entirely.
- *Alternative: send the scene through `/api/dmbk`.* Over 4.5 MB it fails. Rejected.
- *Alternative: overwrite one fixed key per composition.* A failed or partial upload would replace the last good scene. Rejected.

### 6. Reading: list returns records, get returns short-lived URLs
`dmbkAlbumArtworkCompositions(first, after)` is a Relay connection of the viewer's `ready` compositions, newest `updatedAt` first, with a presigned GET for each thumbnail (signing is local; 10 min). `node(id)` on an `AlbumArtworkComposition` returns the record plus a presigned GET `sceneUrl` (5 min). The browser fetches the scene straight from Spaces, so large scenes never cross a Vercel response. It then migrates and validates the scene, as on Load JSON…. Rename and delete are `dmbkAlbumArtworkRenameComposition` / `dmbkAlbumArtworkDeleteComposition` (delete removes the objects as well). Thumbnails stay private like scenes: compositions are personal.

### 7. Storage in the API
There is a new database, `dmbk-album-artwork` (`ALBUM_ARTWORK_DB_NAME`, following the one-database-per-app pattern), with a collection `compositions`. Its strict `$jsonSchema` validator is installed by a `scripts/album-artwork-compositions-collection.ts` script, modelled on the chime script. Fields:
- `_id`, `ownerId`, `name`, `status` (`pending` | `ready`);
- `schemaVersion`, `sceneKey`, `thumbnailKey`, `byteSize`, `summary`;
- `pendingRevision?`, `createdAt`, `updatedAt`.

The index is `{ ownerId: 1, status: 1, updatedAt: -1 }`. The summary is validated loosely at the database level (an object with a bounded layer array), because the vendored JSON Schema already checked it strictly at finalize.

### 8. App proxy: mutations and `signedIn` access
`Operation` gains `kind: 'query' | 'mutation'` (default query) and `access: 'public' | 'signedIn' | 'admin'`. The route keeps refusing raw query text and unknown names. It now forwards a defined mutation, and for `signedIn` it calls `viewerFromRequest()` and returns 401 `unauthenticated` without calling the API when there is no viewer. API errors are mapped as before: `NOT_FOUND` → 404 `not_found`, `FORBIDDEN` → 403, and `BAD_USER_INPUT` (a validation failure on finalize) → 422 with the validator's message, which names the layer and contains no upstream internals.

### 9. Editor: link, dirty marker, Save / Save as…
- `FileMeta` gains `composition?: { id, ownerId, savedAt }`. It is persisted in the index, so the link survives reloads; `fileStore.ts` reads older entries without it. `ownerId` lets Save detect a link from another account and go straight to Save as… without a round trip.
- The tab shows a dirty marker when `updatedAt > composition.savedAt`. Autosave already bumps `updatedAt`, so no extra tracking is needed. An undo back to the saved state still shows as dirty, which is an accepted simplification.
- A new hook, `useCompositionSave`, runs the steps for the active file: serialise, validate, thumbnail, reserve, two PUTs, finalize, then update `FileMeta`. Steps run one at a time per file id, which is how a second save waits for the first. Save as… opens a small name `Modal` (Reshaped `TextField`, Pill buttons) before reserving. Confirming renames the tab only after finalize succeeds.
- The thumbnail is the artboard at 256 px, saved as WebP at quality 0.8, roughly 10–30 KB. Safari can't encode WebP from a canvas (`toBlob` silently returns PNG), so when the blob isn't WebP it's re-encoded as JPEG (the artboard is opaque) and reserve is told `thumbnailType: image/jpeg`.
- File shortcuts (⌘S, ⇧⌘S, ⌘O) are new commands in `matchShortcut` (`lib/commands.ts`), and the File menu shows their glyphs through `shortcutLabel`. The rule that a key is ignored while typing doesn't fit them, so `useEditorShortcuts` checks for them *before* `shouldIgnoreShortcut`. They bail out only inside an open dialog or menu (`data-editor-shortcuts="off"` regions that are overlays, not the Layers panel) or on mobile. They always `preventDefault`. ⌘S during inline text editing calls `exitEditing()` before serialising.
- `SavedCompositionsModal` (Open…) uses `useConnection` for paging, with the same grid pattern as `PhotosBrowser`. Open and Use as template both go through the existing `openFromJSON` path in `useOpenFiles`, with a link or without one.

### 10. Tests
- **Unit:** validator (good and bad fixtures, error messages naming layers), migrations (each earlier form), summary, JSON Schema freshness, zod/Ajv agreement, Fabric drift, operation access, route gating.
- **E2E:** extend the `dmbk` fixture with the new operations and serve presigned PUT/GET at `https://fixtures.e2e/spaces/*`, so the `net` guard stays strict. Cover:
  - save, then save again (same id);
  - Save as… branching;
  - Save on an unlinked file prompting;
  - open and use as template;
  - delete while open;
  - signed-out disabled items;
  - a failing PUT and a failing finalize (previous state kept);
  - Load JSON… with an invalid file naming the layer;
  - Save JSON round trip.

## Risks / Trade-offs

- [The browser's direct PUT needs bucket CORS for each app origin. Spaces matches CORS rules first-match per origin, and the existing `localhost:3000` rule is narrow.] → Add PUT to the app's production origin and to every per-origin rule the app uses, and verify with `curl -X OPTIONS`. Documented in the migration plan and CLAUDE.md.
- [Orphaned objects when a browser reserves and PUTs but never finalizes.] → The next reserve for that record deletes the stale `pendingRevision`'s objects. A small cleanup in the collection script, or a later scheduled job, removes `pending` records older than a day along with their objects.
- [The schema drops a real Fabric property after an upgrade.] → The drift test fails CI (Decision 2).
- [Two tabs or devices Save the same composition.] → Last finalize wins, and a superseded reserve fails cleanly with "saved elsewhere, try again". There is no merge; that's acceptable for one owner.
- [The vendored schema in the API falls behind the app.] → A schema version the API doesn't know is refused at finalize with a clear error, so nothing invalid is stored. The release order (API first) and the pull script keep them in step.
- [Large scenes are slow to save over poor connections.] → The UI shows saving progress per file, and #33 shrinks scenes later. Optional gzip storage is listed under Open Questions.
- [Strict validation refuses old local files that hold odd values.] → Migrations clamp effect values into range, as `getEffects` already does at runtime, instead of refusing them. Only structural problems are refused.

## Migration Plan

1. **dmbk-graphql-api** (companion change `album-artwork-compositions`): vendor schema v1, add the model, repository, mutations and queries, and run the collection script against production, then deploy. Nothing calls it yet.
2. **Bucket CORS:** allow `PUT` (with `GET`, `HEAD`) for `https://sleeve.dmbk.io` and `https://create-album-artwork.vercel.app` and update the existing `http://localhost:3000` rule. Check with `curl -X OPTIONS`.
3. **This app:** ship the composition library first. Load JSON… validation and the new Save JSON document are useful on their own and don't depend on the API. The File menu's account commands and dialogs ship in the same PR, behind the existing session gating.
4. **Rollback:** reverting the app hides the account commands, and IndexedDB files keep working (an unknown `composition` field in `FileMeta` is ignored). Saved compositions stay in the API untouched. Old app versions still open new Save JSON files, through `canvasData`.

## Open Questions

- Store scenes gzip-encoded (`Content-Encoding: gzip`) to cut storage and transfer? This can be added transparently later.
- How many past revisions, if any, to keep, for a future "restore previous version". The design deletes them for now.
