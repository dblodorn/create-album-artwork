# composition-schema Specification

## Purpose

Defines the composition document: the versioned, validated, machine-readable form of one artwork file, shared by local JSON files, account saves and the dmbk API, and designed to grow as editor features are added and to serve as the contract for compositions made from prompts.

## Requirements

### Requirement: Composition document
A composition SHALL be a JSON document with:
- `schemaVersion`: a positive integer naming the version of this schema it follows;
- `name`: the file's name (1–80 characters after trimming);
- `canvasData`: the scene: the artboard's background colour and its objects in back-to-front order, each with its type, geometry, appearance and every custom property the editor writes (effects, lock, and the like);
- `summary`: the derived description (see "Machine-readable summary").

Coordinates in `canvasData` SHALL be in artboard units on the fixed 1000×1000 artboard. The document SHALL NOT contain zoom, pan, selection, undo history, panel layout or any other view or session state. Images the editor adds from uploads, LoRAs, Photos, background removal and Merge/Rasterize SHALL be embedded in the scene (data URLs) in this version; an image added by URL keeps its `https` URL.

The same document SHALL be used for **File → Save JSON** downloads and for compositions saved to an account, so either can be opened wherever the other can.

#### Scenario: Save JSON writes a composition
- **WHEN** the person chooses File → Save JSON for "cover-v2", which has text and an image
- **THEN** the downloaded file holds `schemaVersion`, `name: "cover-v2"`, `canvasData` with both objects and the background, and a `summary`, and no zoom or selection

#### Scenario: Older readers still find the scene
- **WHEN** a composition document is given to code that only reads `canvasData`
- **THEN** it finds the scene in the same shape as files exported before this change

### Requirement: One validator for every entry point
Every composition SHALL be validated against the schema before it reaches the canvas or leaves the editor:
- on **Load JSON…**;
- before saving to an account;
- when opening a composition from an account.

The dmbk API SHALL validate against the same schema version when a save is finalised (see the API's `album-artwork-compositions` capability). A document SHALL be refused when:
- it isn't JSON;
- its `schemaVersion` is unknown or newer than the editor supports;
- the artboard background isn't a colour;
- an object has an unknown type;
- a known property has the wrong type or is out of its range (for example an effect amount outside its slider range);
- an image's source is neither an embedded image nor an `https` URL.

A refusal SHALL name the first problem in plain words, with where it is (for example "Layer 3 (text): blur must be 0–50"), and SHALL leave the canvas and the open files unchanged. Unknown extra properties on a known object type SHALL be dropped with no error, so a file from a newer editor's minor additions still opens.

#### Scenario: Out-of-range effect
- **WHEN** the person loads a composition file of the current `schemaVersion` whose second object has `blurAmount: 900`
- **THEN** no tab opens, and the error names that layer and says blur's allowed range

#### Scenario: Newer version
- **WHEN** the person loads a file with a `schemaVersion` higher than the editor knows
- **THEN** no tab opens, and the error says the file was made by a newer version of the editor

#### Scenario: Unsafe image source
- **WHEN** a file's image object has a `javascript:` or `http:` source
- **THEN** it is refused, naming that layer

### Requirement: Versions migrate forward
The editor SHALL open every earlier form of a scene by migrating it to the current `schemaVersion` before validating:
- a bare scene (an object with `objects`), as written by the earliest exports;
- `{ canvasData }`, as written by Save JSON before this change;
- every earlier `schemaVersion`.

A migration SHALL fill new properties with their neutral defaults, so a migrated scene looks the same as it did. Migrating a file from before `schemaVersion` existed SHALL also clamp effect values into their ranges, as the editor already does when drawing them, and drop images whose `blob:` sources can no longer load, as Load JSON… did before this change. A file SHALL be written only in the current version. Each feature that adds or changes a stored property SHALL bump `schemaVersion` or extend it compatibly, and SHALL add the migration and its tests with the feature.

#### Scenario: Pre-change export
- **WHEN** the person loads a `{ canvasData }` file saved before this change
- **THEN** it opens with the same objects and appearance, and saving it again writes the current `schemaVersion`

#### Scenario: Earliest bare scene
- **WHEN** the person loads a file that is a bare scene with `objects` at the top level
- **THEN** it opens as before

### Requirement: Machine-readable summary
Every composition SHALL carry a `summary`, derived from `canvasData` whenever the document is written and never edited by hand, holding:
- the artboard size (1000×1000 units) and background colour;
- the layer count;
- the layers in back-to-front order, each with its kind (text, image, drawing, shape), whether it is hidden or locked, its bounds in artboard units, its angle, its main colours, the effects whose values aren't neutral, and for text its content, font family and size.

The summary SHALL be compact: it SHALL NOT contain image data, path data or anything that can't be read without decoding. On load, the editor SHALL ignore a stored summary and derive a fresh one, so a mismatched summary never changes the scene.

#### Scenario: Summary describes the layers
- **WHEN** a composition has a background `#111111`, an image, and the text "NIGHT DRIVE" in Anton at 120 with Overprint
- **THEN** its summary lists two layers back to front, the image with its bounds and the text with its content, `Anton`, `120`, its bounds and Overprint among its effects, and no image data

#### Scenario: Summary is rebuilt
- **WHEN** a file is loaded whose `summary` doesn't match its scene
- **THEN** the scene opens unchanged, and the next save writes a summary that matches it

### Requirement: Published schema
The schema for the current version SHALL be published as a JSON Schema document served by the app at a stable URL, alongside a short description of each property and its units and range. It SHALL be generated from the same definition the validator uses, so the two can't drift. Earlier versions' schemas SHALL stay published at their own URLs.

#### Scenario: Fetch the schema
- **WHEN** a client requests the published schema for the current version
- **THEN** it receives a JSON Schema whose version matches the editor's current `schemaVersion`, and a document the editor saves validates against it

#### Scenario: Validator and schema agree
- **WHEN** the test suite validates its fixture compositions with both the editor's validator and the published JSON Schema
- **THEN** every fixture gets the same verdict from both
