# Proposal

## Why

Compositions live only in one browser's IndexedDB: they can't follow a person to another device, can't be shared, and can't be reused as a starting point. Saving them to the person's dmbk account makes each composition durable and reusable as a **template**. Shaping the saved scene as a versioned, validated, machine-readable document is also the groundwork for **compositions generated from prompts**: a model has to read existing compositions and write new ones that the editor will accept.

## What Changes

- **Save and Save as…** (signed in only): **File → Save** stores the active file as a composition owned by the signed-in account. On a file linked to a saved composition, Save updates that composition. On an unlinked file, Save works as Save as…. **File → Save as…** always creates a new composition under a name the person chooses and links the tab to it, so the original is never overwritten. Signed out, both stay visible and say sign-in is needed.
- **Local JSON stays**: **File → Save JSON** and **Load JSON…** keep working for everyone, signed in or not. A downloaded file stays self-contained, with images embedded, so it opens offline and without an account. It uses the same composition schema as an account save, so a local file and a saved composition are interchangeable.
- **Browse and open saved compositions**: a dialog lists the account's compositions (name, thumbnail, updated time) newest first. Picking one opens it **as a template**: a new tab with a copy of the scene, not tied to the original, so editing it never changes the saved composition. Separately, the person can reopen a composition to keep editing it, so later saves update it. Saved compositions can be renamed and deleted.
- **Composition schema**: a versioned schema (`schemaVersion`) for the composition document. It covers the artboard, background, and every object type and custom property the editor writes: effects, the lock flag, fonts, and the like. It is designed to grow: each new feature that adds a property extends the schema, and older versions stay readable. One validator checks the scene in three places: Load JSON…, before upload, and on the server. It replaces today's check, which only confirms `objects` is an array.
- **Machine-readable summary**: besides the full scene, each saved composition records a compact, derived description (artboard size, background, layers in order with kind, text content, font, colours, effects in use, bounds). Machines and people can query and read the summary without parsing the full Fabric JSON. A published JSON Schema is the contract a prompt-driven composer will target later.
- **Storage split**: the full scene JSON is large (images are embedded as data URLs up to 2048 px), so it is stored as a private object in the shared DigitalOcean Space under a new `album-artwork/compositions/` prefix. MongoDB holds only the record: owner, name, schema version, storage key, size, thumbnail, summary and timestamps. The upload goes straight to storage (reserve → upload → finalize, as photo upload does), which keeps it under Vercel's 4.5 MB request-body limit for both the app and the API.
- **dmbk-graphql-api (companion change)**: a new capability in the API repo owns the collection, a strict database-level validator, the Spaces keys, and the owner-scoped mutations and queries: reserve, finalize (which validates the uploaded scene against the schema), list, get (with a short-lived read URL), rename and delete. It also lets this app's client key call them. This app adds no Spaces credentials; the API already holds them.
- The app's `/api/dmbk` proxy, read-only today, gains allowlisted **mutations** that require a signed-in session.

## Capabilities

### New Capabilities
- `composition-schema`: the versioned composition document: what it may contain, how it is validated (Load JSON…, before save, on the server), how versions migrate forward, the derived machine-readable summary, and the published JSON Schema.
- `saved-compositions`: saving the active file to the signed-in account, listing, reopening, opening as a template, renaming and deleting saved compositions; gating and error states in the editor.

### Modified Capabilities
- `open-files`: a file may be linked to a saved composition (so saving updates it), and a file may open from a saved composition or a template copy. Load JSON… validates against the composition schema and says what's wrong instead of a generic error.
- `app-menus`: the File menu gains **Open…**, **Save** and **Save as…** (all account commands); Save JSON and Load JSON… stay.
- `edit-commands`: file shortcuts ⌘S (Save), ⇧⌘S (Save as…) and ⌘O (Open…). They also work while typing, replace the browser's Save page and Open file actions, and say why when the command can't run.
- `graphql-api-access`: the server forwards allowlisted mutations as well as read-only queries; an operation may require a signed-in session (not only admin), and the server refuses it without one before calling the API.

### Companion change (dmbk-graphql-api, separate OpenSpec root)
- New capability `album-artwork-compositions` in `dmbk-graphql-api/openspec/specs/`: storage (collection plus strict `$jsonSchema` validator), owner scoping by account, the reserve/finalize upload into `album-artwork/compositions/<id>.json`, schema validation on finalize, list/get/rename/delete, and per-client access for `create-album-artwork`. The API's validator and this app's validator check the same schema version, and each repo has its own spec for it. The API change has to ship first, because this app calls it.

## Impact

- **This app**: new File menu commands and a saved-compositions dialog; `lib/composition/` (schema, validator, summary, migrations; pure and unit-tested); `uploadCanvas.ts` (`parseSceneFile` uses the validator); `useOpenFiles`/`FileMeta` (link to a saved composition); `lib/dmbk/operations.ts` + `client.ts` (new operations, session-required access); `/api/dmbk` route; e2e coverage with `dmbk` mocks for save, list, open as template, signed-out and failure states; `CHANGELOG.md`; `CLAUDE.md` and `docs/ARCHITECTURE.md` (Spaces is reached through the API, so the planned `DO_SPACES_*` env for this app is no longer needed for compositions).
- **Dependency**: a schema library for the validator (likely `zod`, matching the API's `zod` 4, which can also emit the JSON Schema).
- **dmbk-graphql-api**: new model, repository, mutations and queries, collection validator, Spaces key helpers, client-access rules; checked-in schema copies in clients may need refreshing.
- **Infrastructure**: new private prefix `album-artwork/compositions/` in the `dmbk-io` bucket; the browser's direct PUT needs this app's origins allowed for PUT in the bucket's CORS rules (CORS rules are first-match per origin, so a narrower rule for an origin must list every method that origin needs).
- **Not in scope**: generating compositions from prompts (this change only prepares for it), public sharing or galleries, and moving embedded images out into separate assets when saving to the API (tracked in [#33](https://github.com/dblodorn/create-album-artwork/issues/33) as a later schema version; local JSON stays self-contained either way).
