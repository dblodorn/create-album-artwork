# Spec Delta

## ADDED Requirements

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
