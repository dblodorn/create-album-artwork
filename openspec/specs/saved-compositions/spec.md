# saved-compositions Specification

## Purpose

Lets a signed-in person save their artwork files to their dmbk account, find them again on any device, keep editing them, and start new work from any of them as a template.

## Requirements

### Requirement: Saving needs a signed-in account
Saving to an account and opening from it SHALL require a signed-in session, checked on the server before the dmbk API is called. Signed out, **Open…**, **Save** and **Save as…** SHALL stay visible and say that signing in is needed; choosing one SHALL NOT call the API. Every other editor feature, including Save JSON and Load JSON…, SHALL work the same signed in or not.

#### Scenario: Signed out
- **WHEN** a signed-out person opens the File menu
- **THEN** Open…, Save and Save as… are shown, disabled, with a hint saying to sign in

#### Scenario: Server refuses without a session
- **WHEN** a request to save or list compositions reaches the app's server without a recognised session
- **THEN** the server responds unauthenticated and doesn't call the API

### Requirement: Save updates the linked composition
**File → Save** SHALL save the active file as a composition document (see composition-schema) owned by the signed-in account, together with a small thumbnail of the artboard.
- If the active file is linked to a composition the account still owns, Save SHALL replace that composition's scene, name and thumbnail and keep its identity, without asking.
- If the active file isn't linked, or is linked to a composition the account no longer owns or that no longer exists, Save SHALL do exactly what Save as… does.

#### Scenario: Save again updates
- **WHEN** the person edits the linked "Night Drive" and chooses File → Save
- **THEN** the same composition has the new scene and thumbnail, its updated time changes, and no second composition is created

#### Scenario: Save on an unlinked file
- **WHEN** a signed-in person chooses File → Save on the unlinked file "Night Drive"
- **THEN** the Save as… prompt appears with the name "Night Drive", and nothing is stored until it is confirmed

### Requirement: Save as creates a new composition
**File → Save as…** SHALL always create a new composition and SHALL never change an existing one. It SHALL first ask for a name, prefilled with the file's name (limited like any file name; an empty name can't be confirmed). Confirming SHALL create the composition under that name, rename the active tab to it, and link the tab to the new composition, so later Saves update the new one. Cancelling SHALL store nothing and change nothing. Two compositions MAY share a name.

#### Scenario: Branch off a saved composition
- **WHEN** the linked "Night Drive" is open and the person chooses Save as…, enters "Night Drive alt" and confirms
- **THEN** a new composition "Night Drive alt" is created, the tab is renamed and linked to it, and "Night Drive" is unchanged
- **AND** a later Save updates "Night Drive alt", not "Night Drive"

#### Scenario: First save
- **WHEN** a signed-in person chooses Save as… for the unsaved file "Untitled" and confirms the name "Cover"
- **THEN** a composition "Cover" appears in their saved compositions, and the tab is named "Cover" and linked to it

#### Scenario: Cancel
- **WHEN** the person opens Save as… and cancels
- **THEN** nothing is stored, and the tab's name and link are unchanged

### Requirement: Save progress and failures
While a Save or Save as… is running, the File menu SHALL show that the active file is saving, and another save of the same file SHALL wait until it ends. Success SHALL be confirmed briefly. Saving SHALL NOT change the scene, the undo history or the selection.

A save SHALL refuse a document that fails validation, naming the problem, and SHALL store nothing. When the API or storage fails, the person SHALL be told that the save failed and that the file is still kept in this browser. Nothing partial SHALL be listed, a Save SHALL leave the linked composition as it was, and a failed Save as… SHALL leave the tab's name and link unchanged.

#### Scenario: Large scene
- **WHEN** the active file embeds several 2048 px images and its document is over 4.5 MB
- **THEN** the save succeeds

#### Scenario: Storage failure
- **WHEN** the upload to storage fails during a Save of the linked "Night Drive"
- **THEN** an error says the save failed and the file is kept in this browser, "Night Drive" still holds its previous scene, and the composition list doesn't change

### Requirement: Browse saved compositions
**File → Open…** SHALL open a dialog listing the signed-in account's compositions, newest updated first, each with its thumbnail, name and updated time, loading more as the person scrolls. It SHALL show only that account's compositions. An empty list SHALL say there are no saved compositions yet. A failure to list SHALL show an error with a retry.

#### Scenario: Only my compositions
- **WHEN** two accounts have each saved compositions and one of them opens the dialog
- **THEN** only that account's compositions are listed

#### Scenario: Empty
- **WHEN** a signed-in person with no saved compositions opens the dialog
- **THEN** it says there are none yet, and offers no items

### Requirement: Open a saved composition
From the dialog, each composition SHALL offer two ways in:
- **Open**: opens it in a new tab, linked to the saved composition, so later saves update it. If a tab linked to that composition is already open, Open SHALL switch to that tab instead.
- **Use as template**: opens a copy in a new tab named "<name> copy" (made unique like any name), **not** linked, so its first Save asks for a name and creates a new composition and the original never changes.

Either SHALL validate the document first (see composition-schema). It SHALL then open the composition like Load JSON… does: a new active tab after the last, an empty undo history and a fitted view, with no change to any other open file. While five files are open, both SHALL be disabled with the same explanation as File → New, except Open on a composition that is already open in a tab, which only switches to it.

#### Scenario: Use as template
- **WHEN** the person chooses Use as template on "Night Drive", edits the new tab, chooses Save and confirms the name
- **THEN** a new composition "Night Drive copy" is created, and "Night Drive" is unchanged

#### Scenario: Open an already open composition
- **WHEN** "Night Drive" is open, linked, in the second tab, and the person chooses Open on it
- **THEN** the second tab becomes active and no new tab is created

#### Scenario: Composition fails validation
- **WHEN** a stored composition no longer passes validation
- **THEN** no tab opens, and the error names the problem

### Requirement: Rename and delete saved compositions
In the dialog, the person SHALL be able to rename a composition (same naming limits as files) and delete one after confirming, naming it. Deleting SHALL remove it from the account and SHALL unlink any open tab linked to it, keeping the tab's scene, so its next Save works as Save as…. Renaming a composition SHALL NOT rename an open tab, and renaming a tab SHALL take effect on the composition at its next save.

#### Scenario: Delete while open
- **WHEN** "Night Drive" is open and linked, and the person deletes it from the dialog
- **THEN** it disappears from the list, the tab keeps its scene, and choosing Save on the tab opens the Save as… prompt
