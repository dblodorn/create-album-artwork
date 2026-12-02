# Tasks

## 1. Prerequisites (dmbk-graphql-api and bucket)

- [x] 1.1 Create the companion OpenSpec change `album-artwork-compositions` in `dmbk-graphql-api`, with specs for storage, validator, reserve/finalize, list/get/rename/delete and owner scoping as in design.md Decisions 5–7; verify `openspec validate --strict` passes there
- [x] 1.2 Implement and deploy that change, running the collection script against production; verify a scripted reserve → PUT → finalize → get → delete round trip against the deployed API with this app's key and a test session
- [x] 1.3 Update the `dmbk-io` CORS rules so this app's production origin and `http://localhost:3000` allow `PUT`, `GET` and `HEAD`; verify with `curl -X OPTIONS -H 'Origin: …' -H 'Access-Control-Request-Method: PUT'` against an `album-artwork/compositions/` key

## 2. Composition schema library (`lib/composition/`)

- [x] 2.1 Add `zod` (4.x, matching the API) as a dependency and `ajv` as a dev dependency; verify `npm ci` and `npm run typecheck` pass
- [x] 2.2 Define schema v1 in `schema.ts`: the document (`schemaVersion`, `name`, `canvasData`, `summary`), the background, and a strict object schema per editor object type with Fabric 7.4's properties and our custom properties, effect ranges imported from `EFFECT_RANGE`, and image `src` limited to data image URLs or `https`; verify with unit tests of good and bad fixtures
- [x] 2.3 Add the Fabric drift test: build one of each object type under jsdom (with and without every effect and the lock flag), serialise it, validate it, and assert no key is dropped and the output equals the input; verify it fails when a property is removed from the schema
- [x] 2.4 Implement `validate.ts` returning either the parsed document or the first problem as a plain message naming the layer number, kind and field (e.g. "Layer 3 (text): blur must be 0–50"); verify the messages in unit tests, including unknown type, newer `schemaVersion`, bad background and unsafe image source
- [x] 2.5 Implement `migrate.ts` for the bare scene, `{ canvasData }` and earlier versions, filling neutral defaults and clamping out-of-range effect values; verify with fixtures of each earlier form, including a real pre-change export
- [x] 2.6 Implement `summary.ts` (pure; layer kinds shared with `layerLabel.ts`), with no image or path data; verify the unit tests for the summary scenarios in composition-schema
- [x] 2.7 Implement `document.ts` (canvas + name → validated document, with a fresh summary); verify a round trip: document → `restoreScene` → document gives an equal scene
- [x] 2.8 Generate `public/schemas/composition/v1.json` with `z.toJSONSchema` through an npm script (`schema:composition`), with property descriptions, units and ranges; verify that the freshness test fails on a stale file, and that the zod/Ajv agreement test gives the same verdict on every fixture

## 3. Local files use the composition document

- [x] 3.1 Make `parseSceneFile` in `uploadCanvas.ts` migrate and validate through `lib/composition/`, and name the tab from the document's `name` when present; verify with unit tests, and an e2e test loading an invalid file shows the layer-specific error and opens no tab
- [x] 3.2 Make Save JSON write the composition document (self-contained, images embedded); verify the e2e Save JSON round trip (signed out, network blocked by the `net` fixture) reopens the same scene, and that a pre-change `{ canvasData }` file still loads

## 4. App proxy: mutations and signed-in access

- [x] 4.1 Extend `Operation` in `lib/dmbk/operations.ts` with `kind: 'query' | 'mutation'` and `access: 'public' | 'signedIn' | 'admin'`, and add the composition operations (list, get, reserve, finalize, rename, delete) with variable validators; verify the unit tests for allowed and refused variables
- [x] 4.2 Update the `/api/dmbk` route: forward defined mutations; for `signedIn`, return 401 without calling the API when there is no viewer; map `NOT_FOUND` → 404, `FORBIDDEN` → 403 and `BAD_USER_INPUT` → 422 with the safe message; verify with route unit tests that the upstream is never called when refused
- [x] 4.3 Add the operations' result types to `Operations` in `lib/dmbk/client.ts`, and typed mocks in `e2e/mocks/` with `satisfies`; verify with `npm run typecheck`

## 5. Open files: link to a saved composition

- [x] 5.1 Add `composition?: { id, ownerId, savedAt }` to `FileMeta`, persisted in the index; make `fileStore.ts` accept entries without it; verify unit tests for reading old and new indexes
- [x] 5.2 Show the saved-to-account marker and the dirty marker (`updatedAt > savedAt`) on tabs, with Hint tooltips; verify in e2e that the marker appears after a save, shows dirty after an edit, clears after Save, and survives a reload

## 6. Save and Save as…

- [x] 6.1 Implement the thumbnail (`toCanvasElement(256 / ARTBOARD)`, WebP 0.8) and the browser side of reserve → two PUTs → finalize in `useCompositionSave`, one save at a time per file; verify unit tests of the step sequencing and failure handling with a fake client
- [x] 6.2 Implement Save: update the linked composition when the link's `ownerId` matches the viewer and the API finds it; otherwise run Save as…; verify the e2e tests "Save again updates" (same id, no new composition) and "Save on an unlinked file" (prompt appears)
- [x] 6.3 Implement the Save as… name `Modal` (Reshaped TextField, Pill buttons, empty name can't be confirmed), creating a new composition and then renaming and relinking the tab only after finalize; verify the e2e tests branching off a saved composition, first save, and cancel
- [x] 6.4 Handle progress and failures: a saving state in the menu, a brief success toast, errors that say the file is kept in this browser, and the tab's name and link unchanged on a failed Save as…; verify with e2e tests in which the fixture's PUT fails and finalize returns 422 or 502

## 7. Open…, templates, rename and delete

- [x] 7.1 Build `SavedCompositionsModal`: a paged grid (`useConnection`) of thumbnails, names and updated times, newest first, with empty and error-with-retry states; verify e2e tests for the list, empty and failure states
- [x] 7.2 Implement Open (a linked new tab, or switch to the tab already linked) and Use as template (an unlinked "<name> copy"), both fetching `sceneUrl` and validating, both disabled at five files; verify the e2e scenarios in saved-compositions, including a stored composition that fails validation
- [x] 7.3 Implement rename and delete (confirm naming it), unlinking any open tab on delete; verify the e2e test for delete while open (the next Save prompts Save as…)

## 8. File menu and shortcuts

- [x] 8.1 Restructure the File menu into New, Open…, Load JSON… | Rename…, Close | Save, Save as… | Download PNG, Save JSON | Clear canvas, with signed-out items disabled and a sign-in Hint; verify the e2e test for account items when signed out
- [x] 8.2 Add ⌘S, ⇧⌘S and ⌘O to `matchShortcut` and show their glyphs in the menu; handle them in `useEditorShortcuts` before `shouldIgnoreShortcut` (end inline text editing, skip in dialogs and menus and on mobile, always `preventDefault`, say why when unavailable); verify the unit tests in `commands.test.ts` and the e2e edit-commands scenarios: save while editing text, Save as shortcut, signed out, dialog open, open at the limit

## 9. Docs and wrap-up

- [x] 9.1 Credit zod and Ajv in `lib/colophon.ts`, add a `CHANGELOG.md` entry, and update `CLAUDE.md` (structure, key patterns, env: Spaces reached through the API, no `DO_SPACES_*` in this app) and `docs/ARCHITECTURE.md` (a new compositions section); verify the Changelog and Colophon modals show the new entries
- [x] 9.2 Run `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` (Chromium + WebKit); verify all pass, and run `openspec validate save-compositions --strict`
