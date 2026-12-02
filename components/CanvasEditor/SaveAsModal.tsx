import { useState } from 'react'
import { Modal, Text, TextField, View } from 'reshaped'

import { Pill } from '@/design'

import { SHORTCUTS_OFF } from './lib/keyboard'
import { NAME_MAX } from './lib/openFiles'
import type { CompositionSave } from './lib/useCompositionSave'

/**
 * Save as…: names a new composition in the account. Confirming creates it and
 * moves the tab's link to it; the composition the tab was linked to (if any)
 * is never changed. Mounted only while asking (see CloseFileModal for why).
 */
export function SaveAsModal({ compositions }: { compositions: CompositionSave }) {
  const { prompt } = compositions
  if (!prompt) return null
  return <SaveAsForm key={prompt.fileId} initial={prompt.name} compositions={compositions} />
}

function SaveAsForm({ initial, compositions }: { initial: string; compositions: CompositionSave }) {
  const [name, setName] = useState(initial)
  const valid = name.trim().length > 0
  const submit = () => {
    if (valid) compositions.confirmSaveAs(name)
  }
  return (
    <Modal active onClose={compositions.cancelSaveAs} size="420px" ariaLabel="Save as" attributes={SHORTCUTS_OFF}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <View gap={4}>
          <Modal.Title>Save as</Modal.Title>
          <Text color="neutral-faded">A new composition in your account. The tab is renamed to match and saves to it from now on.</Text>
          <TextField
            name="composition-name"
            value={name}
            onChange={({ value }) => setName(value)}
            inputAttributes={{ 'aria-label': 'Name', maxLength: NAME_MAX, autoFocus: true, onFocus: (e) => e.currentTarget.select() }}
          />
          <View direction="row" gap={2} justify="end">
            <Pill onClick={compositions.cancelSaveAs}>Cancel</Pill>
            <Pill color="primary" disabled={!valid} type="submit">
              Save
            </Pill>
          </View>
        </View>
      </form>
    </Modal>
  )
}
