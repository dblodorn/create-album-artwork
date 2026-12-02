# Spec Delta

## MODIFIED Requirements

### Requirement: File menu
The File menu SHALL contain, in groups:
- **New**, **Open…**, **Load JSON…**;
- **Rename…**, **Close**;
- **Save**, **Save as…**;
- **Download PNG**, **Save JSON**;
- **Clear canvas**.

Every item SHALL act on the active file.

- **New, Open… and Load JSON…** open a new file and are disabled while five files are open (see the open-files capability). Load JSON… SHALL open the scene in a new tab and SHALL NOT replace the active file's scene.
- **Open…** opens the dialog of compositions saved to the account (see the saved-compositions capability).
- **Rename…** starts renaming the active file's tab.
- **Close** closes the active file, asking first if it has objects.
- **Save** updates the composition the active file is linked to, or works as Save as… when it isn't linked; **Save as…** asks for a name and always creates a new composition (see the saved-compositions capability).
- **Download PNG** SHALL download the 3000×3000 PNG export named `<file name>.png`.
- **Save JSON** SHALL download the active file as a self-contained composition document (see the composition-schema capability) named `<file name>.json`, with images embedded. It SHALL work signed in or not, and SHALL NOT need the network.

Open…, Save and Save as… SHALL be disabled when signed out, with a hint saying to sign in.

In download names, characters that aren't allowed in filenames SHALL be replaced.

Clear canvas SHALL be undoable, and SHALL be disabled when the active file has no objects.

#### Scenario: Download PNG
- **WHEN** the active file is "Night Drive" and the person chooses File → Download PNG
- **THEN** the 3000×3000 PNG export downloads as "Night Drive.png"

#### Scenario: Save JSON uses the name
- **WHEN** the active file is "cover-v2" and the person chooses File → Save JSON
- **THEN** "cover-v2.json" downloads, and loading it opens a tab named "cover-v2" with the same scene

#### Scenario: Save JSON offline and signed out
- **WHEN** a signed-out person with no network chooses File → Save JSON
- **THEN** the composition downloads with its images embedded, and loading it later opens the same scene

#### Scenario: Account items signed out
- **WHEN** a signed-out person opens the File menu
- **THEN** Open…, Save and Save as… are disabled and say to sign in, and Save JSON and Load JSON… are enabled

#### Scenario: Unsafe characters
- **WHEN** the active file is named "A/B: mix?" and the person downloads the PNG
- **THEN** the download's name has the slash, colon and question mark replaced, and ends in ".png"

#### Scenario: Clear is undoable
- **WHEN** the person chooses File → Clear canvas and then Edit → Undo
- **THEN** the scene is restored
