# Spec Delta

## MODIFIED Requirements

### Requirement: Load JSON opens a new file
**File → Load JSON…** SHALL open the chosen file as a new file: in a new tab after the last one, made active, with an empty undo history and a fitted view. The file SHALL be validated against the composition schema first, after migrating an earlier form (see composition-schema). The new file's name SHALL be the document's `name` when it has one, and otherwise the chosen file's name without its `.json` extension, limited like any name in both cases. A loaded file SHALL NOT be linked to any saved composition.

Loading SHALL NOT change any file that is already open. If the chosen file isn't a valid composition, no tab SHALL be created, the open files SHALL be unchanged, and the person SHALL be told what's wrong, naming the first problem. Scenes exported before this change SHALL still load.

#### Scenario: Load into a new tab
- **WHEN** "Untitled" is open with objects and the person loads "cover-v2.json"
- **THEN** a new active tab "cover-v2" shows that scene, and "Untitled" still has its objects

#### Scenario: Invalid file
- **WHEN** the person loads a JSON file that isn't a scene
- **THEN** an error says why it isn't a valid composition, and no new tab appears

#### Scenario: Name from the document
- **WHEN** the person loads "download (3).json", whose document's `name` is "Night Drive"
- **THEN** the new tab is named "Night Drive"

## ADDED Requirements

### Requirement: Files can be linked to a saved composition
An open file SHALL be linked to at most one composition saved to the signed-in account (see saved-compositions). The link SHALL be kept with the file across reloads and switches, and SHALL be shown on the tab as a subtle marker, with its tooltip saying the file is saved to the account. A file opened with New, Load JSON… or Use as template SHALL start unlinked. Save as… SHALL move a file's link to the composition it creates.

Changes made since the last Save SHALL be shown on a linked file's tab. Autosave to this browser SHALL continue for every file as before; it SHALL NOT save to the account.

After signing out, linked files SHALL stay open with their scenes, but the account commands SHALL be unavailable until someone signs in. When a different account signs in, Save on a file linked to a composition it doesn't own SHALL work as Save as…, creating a new composition for that account.

#### Scenario: Link survives reload
- **WHEN** a file has been saved to the account and the page is reloaded
- **THEN** the tab still shows it is saved to the account, and the next Save updates the same composition

#### Scenario: Unsaved changes marker
- **WHEN** the person edits a linked file after saving it
- **THEN** its tab shows it has changes not yet saved to the account, and the marker clears after the next Save

#### Scenario: Different account
- **WHEN** a file linked to account A's composition is saved with Save while account B is signed in
- **THEN** the Save as… prompt appears, confirming it creates a new composition for account B, and account A's is unchanged
