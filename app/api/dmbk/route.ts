import { DmbkNotConfiguredError, callDmbkApi } from '@/lib/dmbk/api'
import { readSessionToken, viewerFromRequest } from '@/lib/auth/viewer'
import { getOperation } from '@/lib/dmbk/operations'
import { isSameOrigin } from '@/lib/http/sameOrigin'

/*
 * The browser's way to the dmbk GraphQL API.
 *
 *   POST { operation, variables } → { data } | { error }
 *
 * The API wants this app's key as `X-API-Key`, and the key lives only in the
 * server's env. The viewer's session, from the HTTP-only cookie, is sent as
 * `Authorization: Bearer` when there is one. Only the named operations in `lib/dmbk/operations.ts` are
 * forwarded: forwarding query text would turn this route into a keyed relay
 * for anything the API can do, mutations included.
 *
 * Operations marked `access: 'signedIn'` or `'admin'`, and every mutation,
 * are checked here first (401 signed out, 403 not an admin) and never reach
 * the API otherwise.
 *
 * Errors carry a code and nothing from upstream; the cause is logged here.
 * The API's own refusals pass on as a status: NOT_FOUND 404, FORBIDDEN 403,
 * UNAUTHENTICATED 401, and BAD_USER_INPUT 422 with the API's message (its
 * domain errors are written for the caller, e.g. a validator's first problem).
 */

const REFUSALS: Record<string, [number, string]> = {
  NOT_FOUND: [404, 'not_found'],
  FORBIDDEN: [403, 'forbidden'],
  UNAUTHENTICATED: [401, 'unauthenticated'],
  BAD_USER_INPUT: [422, 'invalid'],
}

const respond = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return respond(403, { error: 'forbidden' })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return respond(400, { error: 'bad_request' })
  }
  if (typeof body !== 'object' || body === null || 'query' in body) {
    return respond(400, { error: 'bad_request' })
  }

  const { operation: name, variables: rawVariables } = body as {
    operation?: unknown
    variables?: unknown
  }
  const operation = getOperation(name)
  const variables = operation?.parseVariables(rawVariables ?? {})
  if (!operation || !variables) return respond(400, { error: 'bad_request' })

  if (operation.access === 'admin' || operation.access === 'signedIn' || operation.kind === 'mutation') {
    // Fails closed: no session, an unknown one, or the API unable to say.
    const viewer = await viewerFromRequest()
    if (!viewer) return respond(401, { error: 'unauthenticated' })
    if (operation.access === 'admin' && !viewer.isAdmin) return respond(403, { error: 'forbidden' })
  }

  try {
    // The viewer's session goes along when there is one. The API answers a
    // stale or forged one as anonymous, so public operations still work.
    const result = await callDmbkApi(operation.query, variables, await readSessionToken())
    if (result.status < 200 || result.status >= 300) {
      console.error(`[api/dmbk] ${name}: upstream responded ${result.status}`)
      return respond(502, { error: 'upstream' })
    }
    const refused = result.errors?.find((e) => REFUSALS[e.extensions?.code ?? ''])
    if (refused) {
      const [status, error] = REFUSALS[refused.extensions!.code!]
      return respond(status, error === 'invalid' ? { error, message: refused.message.slice(0, 300) } : { error })
    }
    if (result.errors?.length || result.data == null) {
      console.error(`[api/dmbk] ${name}: GraphQL errors`, result.errors)
      return respond(502, { error: 'upstream' })
    }
    return respond(200, { data: result.data })
  } catch (error) {
    if (error instanceof DmbkNotConfiguredError) {
      return respond(503, { error: 'not_configured' })
    }
    console.error(`[api/dmbk] ${name}: request failed`, error)
    return respond(502, { error: 'upstream' })
  }
}
