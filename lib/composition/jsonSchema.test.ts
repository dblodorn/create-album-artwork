// @vitest-environment jsdom
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import Ajv2020 from 'ajv/dist/2020'
import { describe, expect, it } from 'vitest'

import { compositionJsonSchema, SCHEMA_PATH } from './jsonSchema'
import { CompositionSchema, SCHEMA_VERSION } from './schema'
import { PIXEL_PNG, sceneOf } from './testFixtures'
import { readComposition } from './validate'

// Vitest runs from the project root (Vite would rewrite a `new URL(…, import.meta.url)` here).
const file = resolve(process.cwd(), 'public', SCHEMA_PATH)
const generated = `${JSON.stringify(compositionJsonSchema(), null, 2)}\n`

// `npm run schema:composition` sets this to rewrite the checked-in copy.
if (process.env.UPDATE_COMPOSITION_SCHEMA) writeFileSync(file, generated)

describe('published JSON Schema', () => {
  it('is up to date with the zod definition (run `npm run schema:composition`)', () => {
    expect(readFileSync(file, 'utf8')).toBe(generated)
  })

  it('names the current version', () => {
    const schema = JSON.parse(readFileSync(file, 'utf8'))
    expect(schema.$id).toMatch(new RegExp(`/schemas/composition/v${SCHEMA_VERSION}\\.json$`))
    expect(schema.properties.schemaVersion.const).toBe(SCHEMA_VERSION)
  })
})

describe('zod and the JSON Schema agree', () => {
  // The options the dmbk API compiles with: strict, so an unknown keyword fails here first, except
  // strictTuples, which wants minItems on a tuple with a rest element (path commands), and with
  // union types (`type: [...]`), which zod writes for unions of primitives.
  const ajv = new Ajv2020({ strict: true, strictTuples: false, allowUnionTypes: true })
  const validate = ajv.compile(JSON.parse(readFileSync(file, 'utf8')))

  const valid = () => readComposition({ canvasData: sceneOf() }, 'Night Drive').composition
  const mutate = (fn: (doc: ReturnType<typeof valid>) => void) => {
    const doc = structuredClone(valid())
    fn(doc)
    return doc
  }

  const fixtures: [string, unknown][] = [
    ['a complete document', valid()],
    ['a minimal document', readComposition({ objects: [{ type: 'Textbox', text: 'Hi' }] }, 'Min').composition],
    ['an empty scene', readComposition({ objects: [] }, 'Empty').composition],
    ['an out-of-range effect', mutate((d) => Object.assign(d.canvasData.objects[1], { blurAmount: 900 }))],
    ['an unknown layer type', mutate((d) => d.canvasData.objects.push({ type: 'Group' } as never))],
    ['a newer version', mutate((d) => Object.assign(d, { schemaVersion: SCHEMA_VERSION + 1 }))],
    ['a bad background', mutate((d) => Object.assign(d.canvasData, { background: 'url(x)' }))],
    ['an http image', mutate((d) => Object.assign(d.canvasData.objects[0], { src: 'http://example.com/a.png' }))],
    ['a script image source', mutate((d) => Object.assign(d.canvasData.objects[0], { src: 'javascript:alert(1)' }))],
    ['an https image', mutate((d) => Object.assign(d.canvasData.objects[0], { src: 'https://example.com/a.png' }))],
    ['a missing name', mutate((d) => Object.assign(d, { name: undefined }))],
    ['an empty name', mutate((d) => Object.assign(d, { name: '' }))],
    ['a missing summary', mutate((d) => Object.assign(d, { summary: undefined }))],
    ['a bad summary', mutate((d) => Object.assign(d.summary, { layerCount: -1 }))],
    ['text without text', mutate((d) => Object.assign(d.canvasData.objects[5], { text: undefined }))],
    ['a bad path command', mutate((d) => Object.assign(d.canvasData.objects[1], { path: [['X', 1]] }))],
    ['opacity above 1', mutate((d) => Object.assign(d.canvasData.objects[2], { opacity: 2 }))],
    ['an unknown extra key', mutate((d) => Object.assign(d.canvasData.objects[2], { fromTheFuture: 1 }))],
    ['a gif image', mutate((d) => Object.assign(d.canvasData.objects[0], { src: PIXEL_PNG.replace('png', 'gif') }))],
  ]

  it.each(fixtures)('%s gets the same verdict', (_name, document) => {
    const json = JSON.parse(JSON.stringify(document)) // as uploaded: undefined keys gone
    expect(validate(json)).toBe(CompositionSchema.safeParse(json).success)
  })

  it('the complete document is valid to both', () => {
    expect(validate(JSON.parse(JSON.stringify(valid())))).toBe(true)
  })
})
