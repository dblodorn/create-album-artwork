import { describe, expect, it } from 'vitest'

import { getOperation, operationNames, COMPOSITION_NAME_MAX, MAX_SCENE_BYTES, MAX_THUMBNAIL_BYTES } from './operations'

describe('operation access', () => {
  it('keeps the LoRA operations public', () => {
    expect(getOperation('LoraTrainings')?.access ?? 'public').toBe('public')
    expect(getOperation('LoraTrainingImages')?.access ?? 'public').toBe('public')
  })

  it('makes DmbkPhotos admin only', () => {
    expect(getOperation('DmbkPhotos')?.access).toBe('admin')
  })

  it("doesn't reach the prototype", () => {
    expect(getOperation('constructor')).toBeUndefined()
  })
})

describe('DmbkPhotos variables', () => {
  const parse = (raw: unknown) => getOperation('DmbkPhotos')!.parseVariables(raw)

  it('accepts a page with no keywords', () => {
    expect(parse({ first: 24 })).toEqual({ first: 24, after: null, keywords: null })
    expect(parse({ first: 24, after: 'abc', keywords: [] })).toEqual({ first: 24, after: 'abc', keywords: null })
  })

  it('trims keywords', () => {
    expect(parse({ first: 1, keywords: [' beach ', 'night'] })?.keywords).toEqual(['beach', 'night'])
  })

  it('rejects bad pages and cursors', () => {
    expect(parse({ first: 0 })).toBeNull()
    expect(parse({ first: 49 })).toBeNull()
    expect(parse({ first: 1.5 })).toBeNull()
    expect(parse({ first: 10, after: '' })).toBeNull()
    expect(parse({ first: 10, after: 'x'.repeat(513) })).toBeNull()
    expect(parse(null)).toBeNull()
  })

  it('rejects bad keywords', () => {
    expect(parse({ first: 10, keywords: 'beach' })).toBeNull()
    expect(parse({ first: 10, keywords: ['  '] })).toBeNull()
    expect(parse({ first: 10, keywords: ['x'.repeat(65)] })).toBeNull()
    expect(parse({ first: 10, keywords: [1] })).toBeNull()
    expect(parse({ first: 10, keywords: Array.from({ length: 11 }, (_, i) => `k${i}`) })).toBeNull()
  })

  it('fixes visibility in the query, not in variables', () => {
    expect(getOperation('DmbkPhotos')!.query).toContain('visibility: ANY')
    expect(parse({ first: 10, visibility: 'VISIBLE' })).not.toHaveProperty('visibility')
  })
})

describe('album-artwork composition operations', () => {
  const id = 'QWxidW1BcnR3b3JrQ29tcG9zaXRpb246YWJj'
  const revision = '0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0'

  it('need a signed-in session, and every mutation does', () => {
    for (const name of ['AlbumArtworkCompositions', 'AlbumArtworkComposition', 'AlbumArtworkReserveSave', 'AlbumArtworkFinalizeSave', 'AlbumArtworkRename', 'AlbumArtworkDelete']) {
      expect(getOperation(name)?.access).toBe('signedIn')
    }
    for (const name of operationNames()) {
      const op = getOperation(name)!
      if (op.kind === 'mutation') expect(op.access === 'signedIn' || op.access === 'admin').toBe(true)
    }
  })

  it('reserve: wraps an input, with or without an id, and trims the name', () => {
    const reserve = getOperation('AlbumArtworkReserveSave')!
    expect(reserve.parseVariables({ name: '  Night Drive ', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/webp' })).toEqual({
      input: { name: 'Night Drive', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/webp' },
    })
    expect(reserve.parseVariables({ id, name: 'N', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/jpeg' })).toEqual({
      input: { id, name: 'N', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/jpeg' },
    })
  })

  it('reserve: refuses what the API would', () => {
    const reserve = getOperation('AlbumArtworkReserveSave')!
    const ok = { name: 'N', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/webp' }
    expect(reserve.parseVariables({ ...ok, name: '   ' })).toBeNull()
    expect(reserve.parseVariables({ ...ok, name: 'x'.repeat(COMPOSITION_NAME_MAX + 1) })).toBeNull()
    expect(reserve.parseVariables({ ...ok, byteSize: MAX_SCENE_BYTES + 1 })).toBeNull()
    expect(reserve.parseVariables({ ...ok, byteSize: 0 })).toBeNull()
    expect(reserve.parseVariables({ ...ok, thumbnailByteSize: MAX_THUMBNAIL_BYTES + 1 })).toBeNull()
    expect(reserve.parseVariables({ ...ok, id: 5 })).toBeNull()
    expect(reserve.parseVariables({ ...ok, thumbnailType: 'image/png' })).toBeNull()
    expect(reserve.parseVariables({ ...ok, extra: 'ignored' })).toEqual({ input: ok })
  })

  it('finalize, rename and delete check their ids and fields', () => {
    expect(getOperation('AlbumArtworkFinalizeSave')!.parseVariables({ id, revision })).toEqual({ input: { id, revision } })
    expect(getOperation('AlbumArtworkFinalizeSave')!.parseVariables({ id, revision: 'nope' })).toBeNull()
    expect(getOperation('AlbumArtworkRename')!.parseVariables({ id, name: ' New ' })).toEqual({ input: { id, name: 'New' } })
    expect(getOperation('AlbumArtworkRename')!.parseVariables({ id, name: '' })).toBeNull()
    expect(getOperation('AlbumArtworkDelete')!.parseVariables({ id })).toEqual({ input: { id } })
    expect(getOperation('AlbumArtworkDelete')!.parseVariables({})).toBeNull()
  })
})
