import { beforeEach, describe, expect, it, vi } from 'vitest'

const viewerFromRequest = vi.fn()
const callDmbkApi = vi.fn()

vi.mock('@/lib/auth/viewer', () => ({
  readSessionToken: vi.fn(async () => 'session-token'),
  viewerFromRequest: () => viewerFromRequest(),
}))
vi.mock('@/lib/dmbk/api', () => ({
  DmbkNotConfiguredError: class extends Error {},
  callDmbkApi: (...args: unknown[]) => callDmbkApi(...args),
}))

const { POST } = await import('./route')

const request = (operation: string, variables: object) =>
  new Request('http://localhost:3000/api/dmbk', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ operation, variables }),
  })

const admin = { id: '1', email: 'a@example.com', name: null, image: null, isAdmin: true }

beforeEach(() => {
  viewerFromRequest.mockReset()
  callDmbkApi.mockReset()
  callDmbkApi.mockResolvedValue({ status: 200, data: { ok: true } })
})

describe('/api/dmbk admin-only operations', () => {
  it('refuses signed-out requests without calling the API', async () => {
    viewerFromRequest.mockResolvedValue(null)
    const res = await POST(request('DmbkPhotos', { first: 10 }))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthenticated' })
    expect(callDmbkApi).not.toHaveBeenCalled()
  })

  it('refuses non-admins without calling the API', async () => {
    viewerFromRequest.mockResolvedValue({ ...admin, isAdmin: false })
    const res = await POST(request('DmbkPhotos', { first: 10 }))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'forbidden' })
    expect(callDmbkApi).not.toHaveBeenCalled()
  })

  it('forwards for admins, with the session', async () => {
    viewerFromRequest.mockResolvedValue(admin)
    const res = await POST(request('DmbkPhotos', { first: 10, keywords: ['beach'] }))
    expect(res.status).toBe(200)
    expect(callDmbkApi).toHaveBeenCalledWith(
      expect.stringContaining('dmbkPhotos('),
      { first: 10, after: null, keywords: ['beach'] },
      'session-token'
    )
  })

  it('leaves public operations alone when signed out', async () => {
    viewerFromRequest.mockResolvedValue(null)
    const res = await POST(request('LoraTrainings', { first: 10 }))
    expect(res.status).toBe(200)
    expect(viewerFromRequest).not.toHaveBeenCalled()
    expect(callDmbkApi).toHaveBeenCalled()
  })
})

describe('/api/dmbk signed-in operations and mutations', () => {
  const member = { ...admin, isAdmin: false }
  const reserve = { name: 'Night Drive', byteSize: 10, thumbnailByteSize: 5, thumbnailType: 'image/webp' }

  it('refuses signed-out requests without calling the API', async () => {
    viewerFromRequest.mockResolvedValue(null)
    for (const [op, vars] of [['AlbumArtworkCompositions', { first: 10 }], ['AlbumArtworkReserveSave', reserve]] as const) {
      const res = await POST(request(op, vars))
      expect(res.status).toBe(401)
    }
    expect(callDmbkApi).not.toHaveBeenCalled()
  })

  it('forwards for any signed-in account, mutations as `input`', async () => {
    viewerFromRequest.mockResolvedValue(member)
    const res = await POST(request('AlbumArtworkReserveSave', reserve))
    expect(res.status).toBe(200)
    expect(callDmbkApi).toHaveBeenCalledWith(
      expect.stringContaining('dmbkAlbumArtworkReserveCompositionSave('),
      { input: reserve },
      'session-token'
    )
  })

  it('refuses invalid variables without calling the API', async () => {
    viewerFromRequest.mockResolvedValue(member)
    const res = await POST(request('AlbumArtworkReserveSave', { ...reserve, byteSize: 0 }))
    expect(res.status).toBe(400)
    expect(callDmbkApi).not.toHaveBeenCalled()
  })

  it.each([
    ['NOT_FOUND', 404, { error: 'not_found' }],
    ['FORBIDDEN', 403, { error: 'forbidden' }],
    ['BAD_USER_INPUT', 422, { error: 'invalid', message: 'Layer 3 (text): blur must be 0–50' }],
  ])('passes on the API refusing with %s', async (code, status, body) => {
    viewerFromRequest.mockResolvedValue(member)
    callDmbkApi.mockResolvedValue({ status: 200, data: null, errors: [{ message: 'Layer 3 (text): blur must be 0–50', extensions: { code } }] })
    const res = await POST(request('AlbumArtworkDelete', { id: 'abc' }))
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual(body)
  })

  it('still masks other GraphQL errors as upstream', async () => {
    viewerFromRequest.mockResolvedValue(member)
    callDmbkApi.mockResolvedValue({ status: 200, data: null, errors: [{ message: 'secret stack', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] })
    const res = await POST(request('AlbumArtworkDelete', { id: 'abc' }))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'upstream' })
  })
})
