import { IText } from 'fabric'
import { useCallback, useMemo, useRef, useState } from 'react'

import { useViewer } from '@/lib/auth/client'
import { compositionFromCanvas } from '@/lib/composition/document'
import { createSaveQueue, type SaveClient, SaveError, uploadComposition } from '@/lib/composition/save'
import { encodeThumbnail, thumbnailCanvas } from '@/lib/composition/thumbnail'
import { CompositionError } from '@/lib/composition/validate'
import { dmbkQuery } from '@/lib/dmbk/client'

import { MAX_OPEN_FILES } from './openFiles'
import type { FabricJSEditor } from './useFabricJSEditor'
import type { OpenFiles } from './useOpenFiles'

/*
 * File → Save and Save as… (saved-compositions). Save updates the composition
 * the active file is linked to; with no link (or one this account doesn't
 * own, or that's gone) it asks for a name like Save as…, which always creates
 * a new composition and moves the tab's link to it. The scene is captured
 * when the command runs, so switching tabs or editing during the upload
 * doesn't change what's saved.
 */

export const SIGN_IN_TO_SAVE = 'Sign in to save to your account. Save JSON in the File menu works without an account.'
export const SIGN_IN_TO_OPEN = 'Sign in to open compositions saved to your account. Load JSON… in the File menu works without an account.'

const client: SaveClient = {
  reserve: async (variables) =>
    (await dmbkQuery('AlbumArtworkReserveSave', variables)).dmbkAlbumArtworkReserveCompositionSave,
  put: async (url, body, contentType) => {
    const res = await fetch(url, { method: 'PUT', body, headers: { 'content-type': contentType } })
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
  },
  finalize: async (variables) =>
    (await dmbkQuery('AlbumArtworkFinalizeSave', variables)).dmbkAlbumArtworkFinalizeCompositionSave.composition,
}

export type SaveAsPrompt = { fileId: string; name: string }

export function useCompositionSave({
  editor,
  files,
  onError,
  onSaved,
}: {
  editor: FabricJSEditor | undefined
  files: OpenFiles
  onError: (message: string) => void
  onSaved: (message: string) => void
}) {
  const { viewer } = useViewer()
  const [prompt, setPrompt] = useState<SaveAsPrompt | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set())
  const queue = useRef(createSaveQueue())
  const latest = useRef({ editor, files, viewer, onError, onSaved })
  latest.current = { editor, files, viewer, onError, onSaved }

  const mark = (fileId: string, on: boolean) =>
    setSaving((current) => {
      const next = new Set(current)
      if (on) next.add(fileId)
      else next.delete(fileId)
      return next
    })

  /** Saves the active file (as `name`) to composition `id`, or to a new one. */
  const save = useCallback(async (fileId: string, name: string, id?: string) => {
    const { editor, files, viewer, onError, onSaved } = latest.current
    if (!editor || !viewer || files.activeId !== fileId) return
    const { canvas } = editor
    const active = canvas.getActiveObject()
    // Inline text editing ends first, so the typed text is in the scene.
    if (active instanceof IText && active.isEditing) active.exitEditing()

    let composition, element
    try {
      await files.flushAutosave()
      composition = compositionFromCanvas(canvas, name)
      element = thumbnailCanvas(canvas)
    } catch (e) {
      onError(`Couldn't save “${name}”: ${e instanceof CompositionError ? e.message : 'the scene couldn’t be read.'}`)
      return
    }
    const savedAt = Date.now()
    const ownerId = viewer.id

    mark(fileId, true)
    try {
      await queue.current.run(fileId, async () => {
        const saved = await uploadComposition(client, { composition, thumbnail: await encodeThumbnail(element), id })
        latest.current.files.setLink(fileId, { id: saved.id, ownerId, savedAt }, id ? undefined : name)
        onSaved(`Saved “${name}” to your account.`)
      })
    } catch (e) {
      const error = e instanceof SaveError ? e : new SaveError('failed', String(e))
      if (error.kind === 'not_found' && id) {
        // The linked composition is gone: the link goes, and this becomes Save as….
        latest.current.files.setLink(fileId, undefined)
        setPrompt({ fileId, name })
      } else if (error.kind === 'invalid') {
        onError(`Couldn't save “${name}”: ${error.message}`)
      } else if (error.kind === 'unauthenticated') {
        onError(`Your session has ended. Sign in again to save “${name}”; it's still kept in this browser.`)
      } else {
        console.error('Save to account failed', error)
        onError(`Couldn't save “${name}” to your account. It's still kept in this browser.`)
      }
    } finally {
      mark(fileId, false)
    }
  }, [])

  const signedIn = !!viewer

  return useMemo(
    () => ({
      signedIn,
      /** The active file is saving (Save waits for it). */
      saving: (fileId: string | null) => !!fileId && saving.has(fileId),
      prompt,
      /** File → Save. */
      save: () => {
        const { files, viewer, onError } = latest.current
        if (!viewer) return onError(SIGN_IN_TO_SAVE)
        const meta = files.activeMeta()
        if (!meta) return
        if (meta.composition && meta.composition.ownerId === viewer.id) {
          void save(meta.id, meta.name, meta.composition.id)
        } else {
          setPrompt({ fileId: meta.id, name: meta.name })
        }
      },
      /** File → Save as…: asks for a name, then creates a new composition. */
      saveAs: () => {
        const { files, viewer, onError } = latest.current
        if (!viewer) return onError(SIGN_IN_TO_SAVE)
        const meta = files.activeMeta()
        if (meta) setPrompt({ fileId: meta.id, name: meta.name })
      },
      confirmSaveAs: (name: string) => {
        const current = prompt
        setPrompt(null)
        if (current && name.trim()) void save(current.fileId, name.trim())
      },
      cancelSaveAs: () => setPrompt(null),
      /** File → Open…: the dialog of saved compositions. */
      browsing,
      browse: () => {
        const { files, viewer, onError } = latest.current
        if (!viewer) return onError(SIGN_IN_TO_OPEN)
        if (!files.canOpenMore) return onError(`${MAX_OPEN_FILES} files are open, the most at once. Close one to open another.`)
        setBrowsing(true)
      },
      closeBrowse: () => setBrowsing(false),
    }),
    [signedIn, saving, prompt, save, browsing]
  )
}

export type CompositionSave = ReturnType<typeof useCompositionSave>
