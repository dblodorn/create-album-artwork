/*
 * Browser-side calls to the dmbk GraphQL API, through `/api/dmbk`.
 *
 * Result types are written by hand to match the query text in
 * `lib/dmbk/operations.ts`; keep the two in step when adding an operation.
 */

export type PageInfo = { hasNextPage: boolean; endCursor: string | null }

export type Connection<T> = {
  edges: { cursor?: string; node: T }[]
  pageInfo: PageInfo
}

export type GeneratedImage = {
  id: string
  url: string
  prompt: string
  width: number | null
  height: number | null
  createdAt: string
}

export type LoraTraining = {
  id: string
  triggerWord: string
  status: string
  createdAt: string
  trainingImageUrls: string[]
  images: { edges: { node: GeneratedImage }[] }
}

export type DmbkPhoto = {
  id: string
  title: string | null
  hidden: boolean | null
  width: number | null
  height: number | null
  thumbUrl: string | null
  displayUrl: string | null
}

export type AlbumArtworkComposition = {
  id: string
  name: string
  schemaVersion: number
  byteSize: number
  createdAt: string
  updatedAt: string
  thumbnailUrl: string | null
}

export type CompositionReservation = {
  compositionId: string
  revision: string
  sceneUploadUrl: string
  thumbnailUploadUrl: string
}

export type Operations = {
  LoraTrainings: {
    variables: { first: number; after?: string | null }
    result: { loraTrainerTrainings: Connection<LoraTraining> }
  }
  LoraTrainingImages: {
    variables: { id: string; first: number; after?: string | null }
    result: {
      node: {
        id: string
        triggerWord: string
        images: Connection<GeneratedImage>
      } | null
    }
  }
  DmbkPhotos: {
    variables: { first: number; after?: string | null; keywords?: string[] | null }
    result: { dmbkPhotos: Connection<DmbkPhoto> }
  }
  AlbumArtworkCompositions: {
    variables: { first: number; after?: string | null }
    result: { dmbkAlbumArtworkCompositions: Connection<AlbumArtworkComposition> }
  }
  AlbumArtworkComposition: {
    variables: { id: string }
    result: { node: (AlbumArtworkComposition & { sceneUrl: string }) | Record<string, never> | null }
  }
  AlbumArtworkReserveSave: {
    variables: { id?: string | null; name: string; byteSize: number; thumbnailByteSize: number; thumbnailType: 'image/webp' | 'image/jpeg' }
    result: { dmbkAlbumArtworkReserveCompositionSave: CompositionReservation }
  }
  AlbumArtworkFinalizeSave: {
    variables: { id: string; revision: string }
    result: { dmbkAlbumArtworkFinalizeCompositionSave: { composition: AlbumArtworkComposition } }
  }
  AlbumArtworkRename: {
    variables: { id: string; name: string }
    result: { dmbkAlbumArtworkRenameComposition: { composition: AlbumArtworkComposition } }
  }
  AlbumArtworkDelete: {
    variables: { id: string }
    result: { dmbkAlbumArtworkDeleteComposition: { deletedId: string } }
  }
}

export type OperationName = keyof Operations

export type DmbkErrorKind =
  | 'not_configured'
  | 'upstream'
  | 'bad_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'invalid'

const KNOWN_ERRORS: DmbkErrorKind[] = ['not_configured', 'bad_request', 'unauthenticated', 'forbidden', 'not_found', 'invalid']

export class DmbkError extends Error {
  /** For 'invalid': the API's own explanation (e.g. the validator's first problem). */
  public detail?: string

  constructor(
    public kind: DmbkErrorKind,
    detail?: string
  ) {
    super(`dmbk API request failed: ${kind}`)
    this.name = 'DmbkError'
    this.detail = detail
  }
}

export async function dmbkQuery<Op extends OperationName>(
  operation: Op,
  variables: Operations[Op]['variables']
): Promise<Operations[Op]['result']> {
  let res: Response
  try {
    res = await fetch('/api/dmbk', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ operation, variables }),
    })
  } catch {
    // Offline, or our own server is down: same outcome for the user.
    throw new DmbkError('upstream')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const error = body?.error
    throw new DmbkError(
      KNOWN_ERRORS.includes(error) ? error : 'upstream',
      typeof body?.message === 'string' ? body.message : undefined
    )
  }
  const { data } = (await res.json()) as { data: Operations[Op]['result'] }
  return data
}
