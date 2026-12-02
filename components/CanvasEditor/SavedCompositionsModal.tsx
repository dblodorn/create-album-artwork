import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader, Modal, Text, TextField, View, useToast } from 'reshaped'

import { Pill } from '@/design'
import { useViewer } from '@/lib/auth/client'
import { OpenError, fetchComposition } from '@/lib/composition/open'
import { CompositionError } from '@/lib/composition/validate'
import { type AlbumArtworkComposition, DmbkError, dmbkQuery } from '@/lib/dmbk/client'
import { useConnection } from '@/lib/dmbk/useConnection'

import css from './CanvasEditor.module.css'
import { SHORTCUTS_OFF } from './lib/keyboard'
import { MAX_OPEN_FILES, NAME_MAX, copyName } from './lib/openFiles'
import type { SerializedScene } from './lib/uploadCanvas'
import type { OpenFiles } from './lib/useOpenFiles'

const PER_PAGE = 24

/*
 * File → Open…: the signed-in account's saved compositions, newest updated
 * first (saved-compositions). Open puts one in a new tab linked to it (or
 * switches to the tab that already is); Use as template opens an unlinked
 * copy, so its first Save creates a new composition. Rename and delete act on
 * the account's copy. Mounted only while open (see CloseFileModal for why).
 */
export function SavedCompositionsModal({
  files,
  open,
  onClose,
}: {
  files: OpenFiles
  open: boolean
  onClose: () => void
}) {
  if (!open) return null
  return (
    <Modal active onClose={onClose} size="560px" ariaLabel="Open from your account" attributes={SHORTCUTS_OFF}>
      <View gap={4}>
        <Modal.Title>Open from your account</Modal.Title>
        <SavedList files={files} onClose={onClose} />
      </View>
    </Modal>
  )
}

function SavedList({ files, onClose }: { files: OpenFiles; onClose: () => void }) {
  const toast = useToast()
  const { viewer } = useViewer()
  const fetchPage = useCallback(async (after: string | null) => {
    const { dmbkAlbumArtworkCompositions: c } = await dmbkQuery('AlbumArtworkCompositions', { first: PER_PAGE, after })
    return { items: c.edges.map((e) => e.node), pageInfo: c.pageInfo }
  }, [])
  const list = useConnection<AlbumArtworkComposition>(fetchPage, 'compositions')
  const { items, status, hasNextPage, loadMore, retry } = list

  // Local edits on top of the loaded pages.
  const [renamed, setRenamed] = useState<Record<string, string>>({})
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const shown = items.filter((c) => !deleted.has(c.id)).map((c) => (renamed[c.id] ? { ...c, name: renamed[c.id] } : c))

  // Infinite scroll: a sentinel after the list, watched within the modal.
  const sentinelRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  const showSentinel = status === 'ready' && hasNextPage
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMoreRef.current(), {
      rootMargin: '0px 0px 200px 0px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [showSentinel])

  const openComposition = async (composition: AlbumArtworkComposition, asTemplate: boolean) => {
    const linked = asTemplate ? undefined : files.linkedTo(composition.id)
    if (linked) {
      await files.switchTo(linked.id)
      onClose()
      return
    }
    if (!viewer || busy) return
    setBusy(composition.id)
    try {
      const { composition: document, dropped: migrated } = await fetchComposition(composition.id, composition.name)
      const scene = document.canvasData as SerializedScene
      const opened = asTemplate
        ? await files.openScene(copyName(composition.name, files.files.map((f) => f.name)), scene)
        : await files.openScene(composition.name, scene, { id: composition.id, ownerId: viewer.id, savedAt: Date.now() })
      if (!opened) return
      const dropped = migrated + opened.dropped
      if (dropped) toast.show({ color: 'warning', text: `${dropped} image(s) in “${composition.name}” couldn't be loaded and were skipped.` })
      onClose()
    } catch (e) {
      const reason =
        e instanceof CompositionError || e instanceof OpenError
          ? e.message
          : e instanceof DmbkError && e.kind === 'not_found'
            ? 'That composition is no longer in your account.'
            : 'Try again.'
      console.error('Failed to open a saved composition', e)
      toast.show({ color: 'critical', text: `Couldn't open “${composition.name}”: ${reason}` })
    } finally {
      setBusy(null)
    }
  }

  const rename = async (composition: AlbumArtworkComposition, name: string) => {
    try {
      const { dmbkAlbumArtworkRenameComposition: r } = await dmbkQuery('AlbumArtworkRename', { id: composition.id, name })
      setRenamed((current) => ({ ...current, [composition.id]: r.composition.name }))
      return true
    } catch (e) {
      console.error('Rename failed', e)
      toast.show({ color: 'critical', text: `Couldn't rename “${composition.name}”. Try again.` })
      return false
    }
  }

  const remove = async (composition: AlbumArtworkComposition) => {
    try {
      await dmbkQuery('AlbumArtworkDelete', { id: composition.id })
      setDeleted((current) => new Set(current).add(composition.id))
      // Open tabs keep their scene; their next Save asks for a name.
      files.unlinkComposition(composition.id)
      toast.show({ text: `Deleted “${composition.name}” from your account.`, timeout: 'short' })
    } catch (e) {
      console.error('Delete failed', e)
      toast.show({ color: 'critical', text: `Couldn't delete “${composition.name}”. Try again.` })
    }
  }

  return (
    <View gap={3}>
      {!files.canOpenMore && (
        <Text variant="caption-1" color="neutral-faded">
          {MAX_OPEN_FILES} files are open, the most at once. Close one to open another.
        </Text>
      )}
      <ul className={css.SavedList} aria-label="Saved compositions" aria-busy={status === 'loading'}>
        {shown.map((composition) => (
          <SavedRow
            key={composition.id}
            composition={composition}
            busy={busy === composition.id}
            canOpen={files.canOpenMore || !!files.linkedTo(composition.id)}
            canTemplate={files.canOpenMore}
            onOpen={() => void openComposition(composition, false)}
            onTemplate={() => void openComposition(composition, true)}
            onRename={(name) => rename(composition, name)}
            onDelete={() => remove(composition)}
          />
        ))}
      </ul>
      {showSentinel && <div ref={sentinelRef} className={css.ScrollSentinel} aria-hidden />}
      {status === 'loading' && (
        <View align="center" paddingBlock={4}>
          <Loader size="medium" ariaLabel="Loading saved compositions" />
        </View>
      )}
      {status === 'error' && (
        <View align="center" gap={3} paddingBlock={4}>
          <Text variant="body-3" color="critical" align="center">
            {list.error instanceof DmbkError && list.error.kind === 'unauthenticated'
              ? 'Sign in again to see your saved compositions.'
              : "Couldn't load your saved compositions."}
          </Text>
          <Pill onClick={retry}>Retry</Pill>
        </View>
      )}
      {status === 'ready' && !shown.length && !hasNextPage && (
        <Text color="neutral-faded" align="center">
          No saved compositions yet. Use File → Save to save one.
        </Text>
      )}
    </View>
  )
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function SavedRow({
  composition,
  busy,
  canOpen,
  canTemplate,
  onOpen,
  onTemplate,
  onRename,
  onDelete,
}: {
  composition: AlbumArtworkComposition
  busy: boolean
  canOpen: boolean
  canTemplate: boolean
  onOpen: () => void
  onTemplate: () => void
  onRename: (name: string) => Promise<boolean>
  onDelete: () => Promise<void>
}) {
  const [mode, setMode] = useState<'idle' | 'renaming' | 'deleting'>('idle')
  const [name, setName] = useState(composition.name)

  return (
    <li className={css.SavedRow} aria-label={composition.name}>
      <span className={css.SavedThumb}>
        {composition.thumbnailUrl && <img src={composition.thumbnailUrl} alt="" loading="lazy" decoding="async" />}
        {busy && (
          <span className={css.LoraThumbBusy}>
            <Loader size="small" ariaLabel="Opening" />
          </span>
        )}
      </span>
      {mode === 'renaming' ? (
        <form
          className={css.SavedInfo}
          onSubmit={async (e) => {
            e.preventDefault()
            if (name.trim() && (await onRename(name.trim()))) setMode('idle')
          }}
        >
          <TextField
            name="rename-composition"
            size="small"
            value={name}
            onChange={({ value }) => setName(value)}
            inputAttributes={{ 'aria-label': `New name for ${composition.name}`, maxLength: NAME_MAX, autoFocus: true }}
          />
          <View direction="row" gap={1}>
            <Pill type="submit" disabled={!name.trim()}>Rename</Pill>
            <Pill onClick={() => setMode('idle')}>Cancel</Pill>
          </View>
        </form>
      ) : mode === 'deleting' ? (
        <View className={css.SavedInfo} gap={1}>
          <Text variant="body-3">Delete “{composition.name}” from your account? Open tabs keep their copy.</Text>
          <View direction="row" gap={1}>
            <Pill onClick={() => setMode('idle')}>Cancel</Pill>
            <Pill color="critical" onClick={() => void onDelete()}>Delete</Pill>
          </View>
        </View>
      ) : (
        <View className={css.SavedInfo} gap={1}>
          <Text variant="body-3" weight="medium" maxLines={1}>{composition.name}</Text>
          <Text variant="caption-1" color="neutral-faded">{formatDate(composition.updatedAt)}</Text>
          <View direction="row" gap={1} wrap>
            <Pill disabled={!canOpen || busy} onClick={onOpen} attributes={{ 'aria-label': `Open ${composition.name}` }}>Open</Pill>
            <Pill disabled={!canTemplate || busy} onClick={onTemplate} attributes={{ 'aria-label': `Use ${composition.name} as a template` }}>
              Use as template
            </Pill>
            <Pill onClick={() => setMode('renaming')} attributes={{ 'aria-label': `Rename ${composition.name}` }}>Rename</Pill>
            <Pill onClick={() => setMode('deleting')} attributes={{ 'aria-label': `Delete ${composition.name}` }}>Delete</Pill>
          </View>
        </View>
      )}
    </li>
  )
}
