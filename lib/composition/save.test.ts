// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

import { DmbkError } from '@/lib/dmbk/client'
import { createSaveQueue, type SaveClient, SaveError, uploadComposition } from './save'
import { readComposition } from './validate'

const composition = readComposition({ objects: [{ type: 'Textbox', text: 'Hi' }] }, 'Night Drive').composition
const thumbnail = { blob: new Blob(['webp-bytes']), type: 'image/webp' as const }
const saved = {
  id: 'c1',
  name: 'Night Drive',
  schemaVersion: 1,
  byteSize: 10,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  thumbnailUrl: null,
}

function fakeClient(overrides: Partial<SaveClient> = {}) {
  const calls: string[] = []
  const client: SaveClient = {
    reserve: vi.fn(async (v) => {
      calls.push(`reserve ${v.id ?? 'new'}`)
      return { compositionId: v.id ?? 'c1', revision: 'r1', sceneUploadUrl: 'https://s/scene', thumbnailUploadUrl: 'https://s/thumb' }
    }),
    put: vi.fn(async (url) => {
      calls.push(`put ${url}`)
    }),
    finalize: vi.fn(async (v) => {
      calls.push(`finalize ${v.id} ${v.revision}`)
      return saved
    }),
    ...overrides,
  }
  return { client, calls }
}

describe('uploadComposition', () => {
  it('reserves, uploads both objects, then finalizes', async () => {
    const { client, calls } = fakeClient()
    await expect(uploadComposition(client, { composition, thumbnail })).resolves.toEqual(saved)
    expect(calls[0]).toBe('reserve new')
    expect(calls.slice(1, 3).sort()).toEqual(['put https://s/scene', 'put https://s/thumb'])
    expect(calls[3]).toBe('finalize c1 r1')
    const reserve = vi.mocked(client.reserve).mock.calls[0][0]
    expect(reserve).toMatchObject({ name: 'Night Drive', thumbnailByteSize: thumbnail.blob.size, thumbnailType: 'image/webp' })
    expect(reserve.byteSize).toBe(new Blob([JSON.stringify(composition)]).size)
    expect(reserve).not.toHaveProperty('id')
  })

  it('saves a new revision of a linked composition', async () => {
    const { client, calls } = fakeClient()
    await uploadComposition(client, { composition, thumbnail, id: 'c9' })
    expect(calls).toContain('reserve c9')
    expect(calls).toContain('finalize c9 r1')
  })

  it('never finalizes when an upload fails', async () => {
    const { client, calls } = fakeClient({ put: vi.fn(async () => Promise.reject(new Error('PUT 403'))) })
    await expect(uploadComposition(client, { composition, thumbnail })).rejects.toMatchObject({ kind: 'failed' })
    expect(calls.some((c) => c.startsWith('finalize'))).toBe(false)
  })

  it.each([
    [new DmbkError('not_found'), 'not_found'],
    [new DmbkError('invalid', 'Layer 1 (text): blur must be 0–50'), 'invalid'],
    [new DmbkError('unauthenticated'), 'unauthenticated'],
    [new DmbkError('upstream'), 'failed'],
  ])('turns %s into a SaveError', async (error, kind) => {
    const { client } = fakeClient({ finalize: vi.fn(async () => Promise.reject(error)) })
    const rejection = await uploadComposition(client, { composition, thumbnail }).catch((e) => e)
    expect(rejection).toBeInstanceOf(SaveError)
    expect(rejection.kind).toBe(kind)
    if (kind === 'invalid') expect(rejection.message).toBe('Layer 1 (text): blur must be 0–50')
  })
})

describe('createSaveQueue', () => {
  it('runs saves of one file one after another, and other files alongside', async () => {
    const queue = createSaveQueue()
    const order: string[] = []
    let release!: () => void
    const first = queue.run('a', () => new Promise<void>((r) => (release = r)).then(() => void order.push('a1')))
    const second = queue.run('a', async () => void order.push('a2'))
    const other = queue.run('b', async () => void order.push('b1'))
    await other
    expect(order).toEqual(['b1'])
    expect(queue.busy('a')).toBe(true)
    release()
    await Promise.all([first, second])
    expect(order).toEqual(['b1', 'a1', 'a2'])
    await Promise.resolve()
    expect(queue.busy('a')).toBe(false)
  })

  it('keeps going after a failed save', async () => {
    const queue = createSaveQueue()
    await expect(queue.run('a', async () => Promise.reject(new Error('nope')))).rejects.toThrow('nope')
    await expect(queue.run('a', async () => 'ok')).resolves.toBe('ok')
  })
})
