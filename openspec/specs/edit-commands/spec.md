# edit-commands Specification

## Purpose

Gives the editor the editing basics of a desktop design tool, following Adobe Illustrator's shortcuts: nudging with the arrow keys, undo and redo, cut, copy and the four paste variants, and the Arrange commands for stacking order.

## Requirements

### Requirement: Shortcuts act on the editor only when the canvas has focus
The editor's shortcuts SHALL work whenever focus is on the canvas or the workspace, which is the page body or anything that isn't a text field or a region with its own keys. In that case they SHALL take the place of the browser's action for the same keys, including find (⌘F), bookmarks (⌘B) and page-level undo. The editor's shortcuts SHALL be ignored, and the browser's behaviour kept, while:
- typing in a text field, text area or select;
- editing text inline on the canvas;
- focus is inside a region that handles its own keys (the Layers panel, an open dialog or menu).

On macOS the command key is ⌘. On other platforms it is Ctrl, and Ctrl+Y SHALL also redo. Shortcuts SHALL NOT fire on mobile user agents, matching the existing shortcuts.

#### Scenario: Find is taken over on the canvas
- **WHEN** focus is on the canvas, an object is copied, and the person presses ⌘F
- **THEN** the copy is pasted in front, and the browser's find bar does not open

#### Scenario: Native undo while editing text
- **WHEN** the person is editing a text box's text on the canvas and presses ⌘Z
- **THEN** the text editing undoes its last typing, as the browser normally does, and the editor's history does not step back

#### Scenario: Typing in a field
- **WHEN** focus is in the background-removal prompt and the person presses ⌘C or ⌘V
- **THEN** the field copies or pastes text as usual, and the editor's clipboard is untouched

### Requirement: Nudge the selection with the arrow keys
With one or more objects selected, pressing an arrow key SHALL move the selection 1 artboard unit in that direction, and Shift+arrow SHALL move it 10 units. A multi-object selection SHALL move together. With nothing selected, arrow keys SHALL do nothing. Arrow keys SHALL NOT change stacking order. Nudging SHALL save like any other move, and a run of nudges with no pause longer than one second, or with no other change between them, SHALL be a single undo step named "Move".

#### Scenario: One-unit nudge
- **WHEN** an object at x = 300 is selected and the person presses →
- **THEN** it is at x = 301, and its stacking position is unchanged

#### Scenario: Ten-unit nudge
- **WHEN** an object at y = 300 is selected and the person presses Shift+↑
- **THEN** it is at y = 290

#### Scenario: Several nudges, one undo
- **WHEN** the person presses → five times in quick succession and then undoes once
- **THEN** the object is back where it was before the first press

### Requirement: Undo and redo
⌘Z SHALL undo the most recent change to the active file's scene, and ⇧⌘Z SHALL redo the most recently undone change. Every change to the scene SHALL be undoable, each as one named step:
- adding an object, by image, text, drawing or paste;
- deleting or cutting;
- moving, scaling or rotating, by pointer, nudge or the scale controls;
- text edits, applied as one step when inline editing ends;
- colour, font, stroke width and background colour;
- reordering by any control;
- Clear canvas;
- applying background removal.

After an undo or redo the canvas, the Layers panel and the autosaved scene SHALL match the restored state. Making a new change after undoing SHALL discard the redo steps.

Each open file SHALL have its own history:
- undo and redo SHALL only ever change the active file;
- a file's history SHALL survive switching to other files and back;
- each history SHALL hold at least the 50 most recent steps of its file;
- histories SHALL last only for the current page session.

A file's history SHALL start empty when it is created with New, opened with Load JSON…, or restored after a page load. Closing a file discards its history. Undo SHALL NOT change the zoom, the pan, the panel positions or which file is active.

#### Scenario: Undo a delete
- **WHEN** the person deletes the selected image and presses ⌘Z
- **THEN** the image is back in its previous stacking position with its properties, and the Layers panel shows it

#### Scenario: Undo Clear
- **WHEN** the person chooses Clear canvas on a scene with four objects and then undoes
- **THEN** all four objects and the background colour are restored

#### Scenario: Redo, then a new change
- **WHEN** the person undoes a move, redoes it, undoes it again, and then adds text
- **THEN** redo is no longer available

#### Scenario: History after reload
- **WHEN** the person makes changes and reloads the page
- **THEN** every open file's scene is restored, and undo has nothing to undo in any of them

#### Scenario: Histories are per file
- **WHEN** the person adds text in file A, switches to file B, and presses ⌘Z
- **THEN** nothing in B changes (B has nothing to undo), and A still has its text and its undo step

#### Scenario: Loaded file starts clean
- **WHEN** the person opens a scene with Load JSON…
- **THEN** undo has nothing to undo in the new tab, and the other files' histories are unchanged

### Requirement: Cut, copy and paste
⌘C SHALL copy the selected objects to the editor's clipboard, and ⌘X SHALL copy them and then delete them. The clipboard SHALL hold editor objects for the current page session, and SHALL keep its contents when the selection changes, when the copied objects are later deleted, when the active file changes, and when the file they came from is closed.

The clipboard SHALL be shared by all open files: objects copied in one file SHALL paste into whichever file is active.

With an empty clipboard, the paste commands SHALL do nothing. Each paste SHALL add new, independent copies, keeping their relative arrangement, select them, and be one undo step named "Paste" in the active file. The variants are:
- **Paste** (⌘V): places the copies centred on the visible part of the artboard, above all other objects.
- **Paste in Front** (⌘F): places the copies at their original positions, directly above the selected object, or above all objects when nothing is selected.
- **Paste in Back** (⌘B): places the copies at their original positions, directly below the selected object, or below all objects when nothing is selected.
- **Paste in Place** (⇧⌘V): places the copies at their original positions, above all other objects.

Copying with nothing selected SHALL leave the clipboard unchanged.

#### Scenario: Copy and paste
- **WHEN** the person copies a text box and presses ⌘V
- **THEN** a second, identical text box appears centred in the visible artboard, on top, selected, and the original is unchanged

#### Scenario: Paste in Back
- **WHEN** the person copies an image, selects a shape that sits in the middle of the stack, and presses ⌘B
- **THEN** the image copy sits at the original image's position, directly below the shape

#### Scenario: Paste in Place keeps arrangement
- **WHEN** the person copies two objects together and presses ⇧⌘V
- **THEN** two copies appear exactly over the originals, keeping their spacing, on top of the stack, both selected

#### Scenario: Paste twice
- **WHEN** the person copies an object and pastes it twice
- **THEN** there are two independent copies, and changing one doesn't change the other

#### Scenario: Cut
- **WHEN** the person cuts the selected object and then pastes in place
- **THEN** the object is removed by the cut and restored at its position by the paste

#### Scenario: Paste into another file
- **WHEN** the person copies an image in file A, switches to file B, and presses ⇧⌘V
- **THEN** a copy of the image appears in B at the same position, as one "Paste" step in B's history, and A is unchanged

#### Scenario: Source file closed
- **WHEN** the person copies objects from a file, closes that file, and pastes in another
- **THEN** the copies are pasted

### Requirement: Arrange shortcuts
With one object selected, these shortcuts SHALL change its stacking order, each as one undo step named "Arrange":
- **Bring to Front** (⇧⌘]): moves it above every other object.
- **Bring Forward** (⌘]): moves it up one place.
- **Send Backward** (⌘[): moves it down one place.
- **Send to Back** (⇧⌘[): moves it below every other object.

A command that wouldn't change the order, such as Bring Forward on the frontmost object, SHALL do nothing and SHALL NOT add an undo step.

#### Scenario: Send backward
- **WHEN** the stack is A, B, C (front to back), B is selected, and the person presses ⌘[
- **THEN** the stack is A, C, B

#### Scenario: Already at the front
- **WHEN** the frontmost object is selected and the person presses ⌘]
- **THEN** nothing changes, and undo still undoes the previous step

### Requirement: Locked layers ignore move, scale and delete commands
While the selected layer is locked (see the `canvas-layers` capability), the commands that would move, resize or remove it SHALL do nothing, and SHALL record no undo step:
- the arrow keys and Shift+arrow keys (nudge);
- the `+`, `=` and `-` scale keys;
- Backspace and Delete;
- Cut (⌘X), which SHALL be disabled in the Edit menu.

Copy (⌘C), the paste commands, the Arrange commands (keys and Edit menu), and Undo and Redo SHALL keep working. A key that does nothing because of a lock SHALL still be kept from the browser, the way an editor shortcut is, so arrow keys don't scroll the page. Clearing the canvas from the File menu SHALL remove locked and hidden layers along with the rest.

#### Scenario: Arrow keys don't move it
- **WHEN** a locked image is selected from its row and the person presses → and Shift+↓ on the canvas
- **THEN** the image doesn't move and the Edit menu's Undo is unchanged

#### Scenario: Delete does nothing
- **WHEN** a locked shape is selected and the person presses Backspace
- **THEN** the shape stays

#### Scenario: Cut is disabled
- **WHEN** a locked layer is selected and the person opens the Edit menu
- **THEN** Cut is disabled, and Copy, Paste and the Arrange commands are enabled

#### Scenario: Copy and arrange still work
- **WHEN** a locked layer is selected and the person presses ⌘C, then Send to Back
- **THEN** the clipboard holds a copy and the layer moves to the back

#### Scenario: Clear canvas
- **WHEN** a scene has a locked image and a hidden text box and the person chooses Clear canvas
- **THEN** both are removed with everything else

### Requirement: File shortcuts
The editor SHALL have shortcuts for the account file commands (see saved-compositions):
- ⌘S: **Save**;
- ⇧⌘S: **Save as…**;
- ⌘O: **Open…**.

On macOS the command key is ⌘ and on other platforms it is Ctrl, as for the other shortcuts. The File menu SHALL show these shortcuts next to their items.

Unlike the editing shortcuts, the file shortcuts SHALL also work while typing in a text field and while editing text on the canvas. Inline text editing SHALL be ended first, so the saved scene has the typed text. They SHALL be ignored only while a dialog or menu is open, or on mobile user agents. Whenever they're handled, they SHALL take the place of the browser's action for the same keys, so the browser's Save page and Open file dialogs never appear.

When the command can't run, the shortcut SHALL say why, in the same words as the disabled menu item, and do nothing else. That covers: signed out (sign in to save, with Save JSON still available from the File menu), five files open for ⌘O, or a save of the same file already running (it waits, as the menu item does).

#### Scenario: Save while editing text
- **WHEN** a signed-in person is typing in a canvas text box in the linked file "Night Drive" and presses ⌘S
- **THEN** text editing ends, "Night Drive" is saved with the typed text, and the browser's Save page dialog doesn't open

#### Scenario: Save as shortcut
- **WHEN** a signed-in person presses ⇧⌘S with focus on the canvas
- **THEN** the Save as… prompt appears with the file's name

#### Scenario: Signed out
- **WHEN** a signed-out person presses ⌘S
- **THEN** a message says signing in is needed to save to the account and that Save JSON is in the File menu, nothing is stored, and the browser's dialog doesn't open

#### Scenario: Dialog open
- **WHEN** the Save as… prompt is open and the person presses ⌘S
- **THEN** no second save starts

#### Scenario: Open at the limit
- **WHEN** five files are open and the person presses ⌘O
- **THEN** the message says at most five files can be open, and no dialog opens

#### Scenario: Other platforms
- **WHEN** a signed-in person on Windows presses Ctrl+Shift+S
- **THEN** the Save as… prompt appears
