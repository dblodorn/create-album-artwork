import type { AlbumArtworkComposition, Operations } from '@/lib/dmbk/client'

import { PHOTO_URL, SPACES_URL } from './dmbk'

/*
 * A stand-in for the dmbk API's saved compositions and the Space behind them,
 * for the e2e tests: reserve → PUT to the presigned URLs → finalize, list, get,
 * rename, delete, owner-free (the page has one viewer). Results are typed
 * against the client's own types, like the static mocks.
 */

type Reply = { status: number; json: object }
type Entry = {
  meta: AlbumArtworkComposition
  ready: boolean
  scene: string | null
  pending: { revision: string; scene?: string; thumbnail?: boolean } | null
}

const ok = <Op extends keyof Operations>(_op: Op, data: Operations[Op]['result']): Reply => ({ status: 200, json: { data } })
const refuse = (status: number, error: string, message?: string): Reply => ({ status, json: message ? { error, message } : { error } })

export const globalId = (raw: string) => Buffer.from(`AlbumArtworkComposition:${raw}`).toString('base64')
const rawId = (id: string) => Buffer.from(id, 'base64').toString('utf8').split(':')[1] ?? ''

export function compositionStore() {
  const entries = new Map<string, Entry>()
  let seq = 0
  let clock = Date.parse('2026-12-01T00:00:00.000Z')
  const tick = () => new Date((clock += 1000)).toISOString()
  const failures = new Map<string, Reply>()
  let failUploads = false

  const sceneUrl = (raw: string, revision: string) => `${SPACES_URL}/${raw}/${revision}.json`
  const thumbnailUrl = (raw: string, revision: string) => `${SPACES_URL}/${raw}/${revision}.webp`
  const ready = () => [...entries.values()].filter((e) => e.ready)

  function handle(operation: string, variables: Record<string, unknown>): Reply {
    const failure = failures.get(operation)
    if (failure) {
      failures.delete(operation)
      return failure
    }
    const entryFor = (id: unknown) => entries.get(rawId(String(id)))
    switch (operation) {
      case 'AlbumArtworkCompositions': {
        const list = ready().sort((a, b) => b.meta.updatedAt.localeCompare(a.meta.updatedAt))
        return ok(operation, {
          dmbkAlbumArtworkCompositions: {
            edges: list.map((e) => ({ cursor: e.meta.id, node: e.meta })),
            pageInfo: { hasNextPage: false, endCursor: list.at(-1)?.meta.id ?? null },
          },
        })
      }
      case 'AlbumArtworkComposition': {
        const entry = entryFor(variables.id)
        if (!entry?.ready) return ok(operation, { node: null })
        return ok(operation, { node: { ...entry.meta, sceneUrl: `${SPACES_URL}/${rawId(entry.meta.id)}/current.json` } })
      }
      case 'AlbumArtworkReserveSave': {
        const revision = `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`
        let entry: Entry | undefined
        if (variables.id) {
          entry = entryFor(variables.id)
          if (!entry) return refuse(404, 'not_found')
        } else {
          const raw = String(seq).padStart(24, '0')
          const at = tick()
          entry = {
            meta: { id: globalId(raw), name: String(variables.name), schemaVersion: 1, byteSize: 0, createdAt: at, updatedAt: at, thumbnailUrl: null },
            ready: false,
            scene: null,
            pending: null,
          }
          entries.set(raw, entry)
        }
        entry.pending = { revision }
        const raw = rawId(entry.meta.id)
        return ok(operation, {
          dmbkAlbumArtworkReserveCompositionSave: {
            compositionId: entry.meta.id,
            revision,
            sceneUploadUrl: sceneUrl(raw, revision),
            thumbnailUploadUrl: thumbnailUrl(raw, revision),
          },
        })
      }
      case 'AlbumArtworkFinalizeSave': {
        const entry = entryFor(variables.id)
        if (!entry) return refuse(404, 'not_found')
        const pending = entry.pending
        const drop = () => {
          entry.pending = null
          if (!entry.ready) entries.delete(rawId(entry.meta.id))
        }
        if (!pending || pending.revision !== variables.revision) return refuse(422, 'invalid', 'This save was superseded by a newer one. Try saving again.')
        if (!pending.scene || !pending.thumbnail) {
          drop()
          return refuse(422, 'invalid', 'The scene was never uploaded.')
        }
        const document = JSON.parse(pending.scene) as { schemaVersion?: unknown; name?: unknown; canvasData?: { objects?: unknown } }
        if (document.schemaVersion !== 1 || typeof document.name !== 'string' || !Array.isArray(document.canvasData?.objects)) {
          drop()
          return refuse(422, 'invalid', 'The scene is not a valid composition.')
        }
        entry.scene = pending.scene
        entry.pending = null
        entry.ready = true
        entry.meta = { ...entry.meta, name: document.name, byteSize: pending.scene.length, updatedAt: tick(), thumbnailUrl: `${PHOTO_URL}?${rawId(entry.meta.id)}` }
        return ok(operation, { dmbkAlbumArtworkFinalizeCompositionSave: { composition: entry.meta } })
      }
      case 'AlbumArtworkRename': {
        const entry = entryFor(variables.id)
        if (!entry?.ready) return refuse(404, 'not_found')
        entry.meta = { ...entry.meta, name: String(variables.name), updatedAt: tick() }
        return ok(operation, { dmbkAlbumArtworkRenameComposition: { composition: entry.meta } })
      }
      case 'AlbumArtworkDelete': {
        const entry = entryFor(variables.id)
        if (!entry) return refuse(404, 'not_found')
        entries.delete(rawId(entry.meta.id))
        return ok(operation, { dmbkAlbumArtworkDeleteComposition: { deletedId: entry.meta.id } })
      }
    }
    return refuse(400, 'bad_request')
  }

  /** A PUT to a presigned URL (path after SPACES_URL). False when the upload is made to fail. */
  function put(path: string, body: string): boolean {
    if (failUploads) return false
    const [raw, file] = path.split('/')
    const entry = entries.get(raw)
    const [revision, extension] = file.split('.')
    if (!entry?.pending || entry.pending.revision !== revision) return false
    // Playwright's WebKit doesn't expose Blob bodies (the thumbnail), only strings (the scene).
    if (extension === 'json') {
      if (!body) return false
      entry.pending.scene = body
    } else entry.pending.thumbnail = true
    return true
  }

  /** A GET of a scene URL: the current scene. */
  function get(path: string): string | null {
    const [raw] = path.split('/')
    return entries.get(raw)?.scene ?? null
  }

  return {
    handle,
    put,
    get,
    /** Saved (ready) compositions, oldest first. */
    list: () => ready().map((e) => ({ ...e.meta, document: JSON.parse(e.scene!) as { name: string; canvasData: { objects: { text?: string }[] } } })),
    /** Adds a ready composition holding `document`. */
    seed(document: { name: string } & Record<string, unknown>) {
      const raw = String(++seq).padStart(24, '0')
      const at = tick()
      entries.set(raw, {
        meta: { id: globalId(raw), name: document.name, schemaVersion: 1, byteSize: 1, createdAt: at, updatedAt: at, thumbnailUrl: `${PHOTO_URL}?${raw}` },
        ready: true,
        scene: JSON.stringify(document),
        pending: null,
      })
      return globalId(raw)
    },
    /** The next call to `operation` gets this reply instead. */
    failNext: (operation: string, status: number, error: string, message?: string) => failures.set(operation, refuse(status, error, message)),
    failUploads: (fail = true) => {
      failUploads = fail
    },
  }
}

export type CompositionStore = ReturnType<typeof compositionStore>
