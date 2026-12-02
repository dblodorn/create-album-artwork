import { z } from 'zod'

import { CompositionSchema, SCHEMA_VERSION } from './schema'

/*
 * The published JSON Schema (composition-schema, "Published schema"),
 * generated from the zod definition so the two can't drift. Checked in at
 * `public/schemas/composition/v<N>.json` and served at the URL below; the dmbk
 * API vendors a copy. Regenerate with `npm run schema:composition`.
 *
 * `io: 'input'` publishes what a writer may send: properties with a default
 * are optional and carry it.
 */

export const SCHEMA_PATH = `schemas/composition/v${SCHEMA_VERSION}.json`
export const SCHEMA_URL = `https://sleeve.dmbk.io/${SCHEMA_PATH}`

export function compositionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(CompositionSchema, { io: 'input', target: 'draft-2020-12' })
  return {
    $schema: schema.$schema,
    $id: SCHEMA_URL,
    title: `Album artwork composition, version ${SCHEMA_VERSION}`,
    ...schema,
  }
}
