import { dmbkQuery } from '@/lib/dmbk/client'

import { type ReadResult, readComposition } from './validate'

/*
 * Reading a composition saved to the account (saved-compositions): its record
 * from the dmbk API, then its scene straight from storage by the short-lived
 * URL (so a large scene never passes through a Vercel function), migrated and
 * validated like Load JSON….
 */

export class OpenError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OpenError'
  }
}

export async function fetchComposition(id: string, fallbackName: string): Promise<ReadResult> {
  const { node } = await dmbkQuery('AlbumArtworkComposition', { id })
  if (!node || !('sceneUrl' in node)) throw new OpenError('That composition is no longer in your account.')
  const res = await fetch(node.sceneUrl)
  if (!res.ok) throw new OpenError('Its scene couldn’t be downloaded. Try again.')
  return readComposition(await res.json(), node.name || fallbackName)
}
