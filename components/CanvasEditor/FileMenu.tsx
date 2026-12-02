import { useRef } from 'react'
import { Button, DropdownMenu, Text, useToast } from 'reshaped'

import css from './CanvasEditor.module.css'
import { SHORTCUTS_OFF } from './lib/keyboard'
import { MAX_OPEN_FILES } from './lib/openFiles'
import { downloadJSON, downloadPNG } from './lib/uploadCanvas'
import type { FabricJSEditor } from './lib/useFabricJSEditor'
import { type Platform, fileShortcutLabel } from './lib/commands'
import type { CompositionSave } from './lib/useCompositionSave'
import type { OpenFiles } from './lib/useOpenFiles'

export function FileMenu({
  editor,
  files,
  compositions,
  platform,
  hasObjects,
}: {
  editor: FabricJSEditor | undefined
  files: OpenFiles
  compositions: CompositionSave
  platform: Platform
  hasObjects: boolean
}) {
  const toast = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { canOpenMore, activeName } = files
  const saving = compositions.saving(files.activeId)
  const shortcut = (id: Parameters<typeof fileShortcutLabel>[0]) => (
    <span className={css.MenuShortcut}>{fileShortcutLabel(id, platform)}</span>
  )

  const handleLoadJSONFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    // Opens in a new tab; a file that isn't a scene opens nothing (and says so).
    const dropped = await files.openFromJSON(file)
    if (dropped) {
      toast.show({
        color: 'warning',
        text: `${dropped} image(s) in that file referenced temporary blob: URLs and were skipped.`,
      })
    }
  }

  const saveJSON = () => {
    if (!editor) return
    try {
      downloadJSON(editor, activeName)
    } catch (e) {
      console.error('Failed to save JSON', e)
      toast.show({ color: 'critical', text: `Couldn't save “${activeName}” as JSON: ${e instanceof Error ? e.message : 'unknown error'}` })
    }
  }

  return (
    <>
      <DropdownMenu position="bottom-start">
        <DropdownMenu.Trigger>
          {(attributes) => (
            <Button size="small" variant="ghost" attributes={attributes}>
              File
            </Button>
          )}
        </DropdownMenu.Trigger>
        <DropdownMenu.Content attributes={SHORTCUTS_OFF}>
          <DropdownMenu.Section>
            <DropdownMenu.Item disabled={!canOpenMore} onClick={() => void files.newFile()}>
              New
            </DropdownMenu.Item>
            <DropdownMenu.Item
              disabled={!canOpenMore || !compositions.signedIn}
              onClick={compositions.browse}
              endSlot={shortcut('open')}
            >
              Open…
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={!canOpenMore} onClick={() => fileInputRef.current?.click()}>
              Load JSON…
            </DropdownMenu.Item>
            {!canOpenMore ? (
              <Text variant="caption-1" color="neutral-faded" className={css.MenuNote}>
                {MAX_OPEN_FILES} files are open, the most at once. Close one to open another.
              </Text>
            ) : (
              !compositions.signedIn && (
                <Text variant="caption-1" color="neutral-faded" className={css.MenuNote}>
                  Sign in to open from your account.
                </Text>
              )
            )}
          </DropdownMenu.Section>
          <DropdownMenu.Section>
            <DropdownMenu.Item onClick={files.startRename}>Rename…</DropdownMenu.Item>
            <DropdownMenu.Item onClick={() => files.activeId && void files.requestClose(files.activeId)}>
              Close
            </DropdownMenu.Item>
          </DropdownMenu.Section>
          <DropdownMenu.Section>
            <DropdownMenu.Item disabled={!compositions.signedIn || saving} onClick={compositions.save} endSlot={shortcut('save')}>
              {saving ? 'Saving…' : 'Save'}
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={!compositions.signedIn} onClick={compositions.saveAs} endSlot={shortcut('saveAs')}>
              Save as…
            </DropdownMenu.Item>
            {!compositions.signedIn && (
              <Text variant="caption-1" color="neutral-faded" className={css.MenuNote}>
                Sign in to save to your account.
              </Text>
            )}
          </DropdownMenu.Section>
          <DropdownMenu.Section>
            <DropdownMenu.Item onClick={() => editor && void downloadPNG(editor, activeName)}>
              Download PNG
            </DropdownMenu.Item>
            <DropdownMenu.Item onClick={saveJSON}>
              Save JSON
            </DropdownMenu.Item>
          </DropdownMenu.Section>
          <DropdownMenu.Section>
            <DropdownMenu.Item
              color="critical"
              disabled={!hasObjects}
              onClick={() => editor?.deleteAll()}
            >
              Clear canvas
            </DropdownMenu.Item>
          </DropdownMenu.Section>
        </DropdownMenu.Content>
      </DropdownMenu>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleLoadJSONFile}
        hidden
      />
    </>
  )
}
