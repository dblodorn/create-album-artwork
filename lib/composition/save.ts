import { DmbkError, type AlbumArtworkComposition, type CompositionReservation } from '@/lib/dmbk/client'
import type { Composition } from './schema'

/*
 * Saving a composition to the signed-in account (saved-compositions): reserve
 * a revision, PUT the scene and thumbnail straight to storage, finalize. Pure
 * apart from the client it's given, so the sequence and its failures are
 * tested without a browser.
 */

export type ThumbnailType = 'image/webp' | 'image/jpeg'
export type Thumbnail = { blob: Blob; type: ThumbnailType }

export type SaveClient = {
  reserve(variables: {
    id?: string | null
    name: string
    byteSize: number
    thumbnailByteSize: number
    thumbnailType: ThumbnailType
  }): Promise<CompositionReservation>
  put(url: string, body: Blob | string, contentType: string): Promise<void>
  finalize(variables: { id: string; revision: string }): Promise<AlbumArtworkComposition>
}

export type SaveErrorKind =
  /** The linked composition is gone or not this account's: Save becomes Save as…. */
  | 'not_found'
  /** The API refused the document; `message` says why. */
  | 'invalid'
  | 'unauthenticated'
  /** Anything else: storage, network, the API. */
  | 'failed'

export class SaveError extends Error {
  constructor(
    public kind: SaveErrorKind,
    message: string
  ) {
    super(message)
    this.name = 'SaveError'
  }
}

function asSaveError(error: unknown): SaveError {
  if (error instanceof SaveError) return error
  if (error instanceof DmbkError) {
    if (error.kind === 'not_found') return new SaveError('not_found', 'That composition is no longer in your account.')
    if (error.kind === 'invalid') return new SaveError('invalid', error.detail ?? 'The composition isn’t valid.')
    if (error.kind === 'unauthenticated') return new SaveError('unauthenticated', 'Your session has ended.')
  }
  return new SaveError('failed', error instanceof Error ? error.message : String(error))
}

/**
 * Uploads `composition` with its thumbnail: a new composition without `id`
 * (Save as…), a new revision of composition `id` otherwise (Save). Resolves
 * with the saved composition; rejects with a SaveError.
 */
export async function uploadComposition(
  client: SaveClient,
  { composition, thumbnail, id }: { composition: Composition; thumbnail: Thumbnail; id?: string }
): Promise<AlbumArtworkComposition> {
  try {
    const scene = JSON.stringify(composition)
    const reservation = await client.reserve({
      ...(id ? { id } : {}),
      name: composition.name,
      byteSize: new Blob([scene]).size, // UTF-8 bytes, as stored
      thumbnailByteSize: thumbnail.blob.size,
      thumbnailType: thumbnail.type,
    })
    await Promise.all([
      client.put(reservation.sceneUploadUrl, scene, 'application/json'),
      client.put(reservation.thumbnailUploadUrl, thumbnail.blob, thumbnail.type),
    ])
    return await client.finalize({ id: reservation.compositionId, revision: reservation.revision })
  } catch (error) {
    throw asSaveError(error)
  }
}

/** One save at a time per file: a second save of the same file starts when the first ends. */
export function createSaveQueue() {
  const tails = new Map<string, Promise<unknown>>()
  return {
    run<T>(fileId: string, fn: () => Promise<T>): Promise<T> {
      const previous = tails.get(fileId) ?? Promise.resolve()
      const next = previous.then(fn, fn)
      const tail = next.catch(() => undefined)
      tails.set(fileId, tail)
      void tail.then(() => {
        if (tails.get(fileId) === tail) tails.delete(fileId)
      })
      return next
    },
    busy: (fileId: string) => tails.has(fileId),
  }
}
