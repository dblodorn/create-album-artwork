// @vitest-environment jsdom
import { Circle, Line, Path, Rect, Textbox } from 'fabric'
import { describe, expect, it } from 'vitest'

import { compositionFromCanvas } from './document'
import { migrate } from './migrate'
import { MAX_OBJECTS, SCHEMA_VERSION } from './schema'
import { summarize } from './summary'
import { everyObject, PIXEL_PNG, quietCanvas, sceneOf } from './testFixtures'
import { checkComposition, CompositionError, readComposition, readCompositionText } from './validate'

const doc = (canvasData: unknown, extra: Record<string, unknown> = {}) => ({
  schemaVersion: SCHEMA_VERSION,
  name: 'Night Drive',
  canvasData,
  ...extra,
})

const refusal = (input: unknown) => {
  try {
    readComposition(input, 'fallback')
  } catch (error) {
    expect(error).toBeInstanceOf(CompositionError)
    return (error as Error).message
  }
  throw new Error('expected a refusal')
}

describe('drift: the schema keeps everything Fabric writes', () => {
  it('keeps every key and value of every object type', () => {
    const scene = sceneOf()
    const { composition } = readComposition(doc(scene), 'x')
    expect(composition.canvasData.objects).toHaveLength(scene.objects.length)
    composition.canvasData.objects.forEach((parsed, i) => {
      expect(Object.keys(parsed).sort()).toEqual(Object.keys(scene.objects[i]).sort())
      expect(parsed).toEqual(scene.objects[i])
    })
    expect(composition.canvasData.background).toBe('#111111')
  })

  it('keeps neutral, default-constructed objects unchanged too', () => {
    everyObject() // installs the editor's properties
    const scene = sceneOf([new Textbox('x'), new Rect(), new Circle(), new Line(), new Path('M 0 0 L 1 1')], '#ffffff')
    const { composition } = readComposition(doc(scene), 'x')
    expect(composition.canvasData.objects).toEqual(scene.objects)
  })
})

describe('validation', () => {
  it('names the layer and the effect range', () => {
    const scene = sceneOf()
    scene.objects[1].blurAmount = 900
    expect(refusal(doc(scene))).toBe('Layer 2 (drawing): blur must be 0–50')
  })

  it('refuses an unknown layer type', () => {
    expect(refusal(doc({ objects: [{ type: 'Group' }] }))).toBe('Layer 1: unknown layer type “Group”')
  })

  it('refuses a newer schemaVersion', () => {
    expect(refusal({ ...doc(sceneOf()), schemaVersion: SCHEMA_VERSION + 1 })).toMatch(/newer version of the editor/)
  })

  it('refuses a background that is not a colour', () => {
    expect(refusal(doc({ background: 'url(x)', objects: [] }))).toBe('Background must be a colour')
  })

  it.each(['javascript:alert(1)', 'http://example.com/a.png', 'data:text/html;base64,AAAA'])(
    'refuses the image source %s',
    (src) => {
      const scene = sceneOf()
      scene.objects[0].src = src
      expect(refusal(doc(scene))).toBe(
        'Layer 1 (image): src must be an embedded image (PNG, JPEG, WebP, GIF or AVIF) or an https URL'
      )
    }
  )

  it('accepts an https image source', () => {
    const scene = sceneOf()
    scene.objects[0].src = 'https://dmbk-io.sfo2.digitaloceanspaces.com/a.png'
    expect(() => readComposition(doc(scene), 'x')).not.toThrow()
  })

  it('says a missing required field is missing', () => {
    expect(refusal(doc({ objects: [{ type: 'Textbox' }] }))).toBe('Layer 1 (text): text is missing')
  })

  it('refuses too many layers', () => {
    const objects = Array.from({ length: MAX_OBJECTS + 1 }, () => ({ type: 'Rect' }))
    expect(refusal(doc({ objects }))).toBe(`The scene has too many layers (at most ${MAX_OBJECTS})`)
  })

  it('drops unknown keys on a known type', () => {
    const scene = sceneOf()
    scene.objects[2].fromTheFuture = 1
    const { composition } = readComposition(doc(scene), 'x')
    expect(composition.canvasData.objects[2]).not.toHaveProperty('fromTheFuture')
  })

  it('fills defaults, so a minimal hand-written object opens', () => {
    const { composition } = readComposition(doc({ objects: [{ type: 'Textbox', text: 'Hi' }] }), 'x')
    const [text] = composition.canvasData.objects
    expect(text).toMatchObject({ type: 'Textbox', text: 'Hi', fontSize: 40, blurAmount: 0, overprintAmount: 67, layerLocked: false })
  })

  it('refuses text that is not JSON', () => {
    expect(() => readCompositionText('{nope', 'x')).toThrow('This file isn’t JSON.')
  })

  it('uses the fallback name when the document has none, and its own otherwise', () => {
    expect(readComposition({ canvasData: sceneOf() }, 'cover-v2').composition.name).toBe('cover-v2')
    expect(readComposition(doc(sceneOf()), 'download (3)').composition.name).toBe('Night Drive')
  })

  it('checkComposition refuses a document without a valid summary', () => {
    const { composition } = readComposition(doc(sceneOf()), 'x')
    expect(checkComposition(composition)).toEqual(composition)
    expect(() => checkComposition({ ...composition, summary: { nope: true } })).toThrow(CompositionError)
  })
})

describe('migration', () => {
  it('reads a pre-change { canvasData } export unchanged, writing the current version', () => {
    const scene = sceneOf()
    const { composition } = readComposition({ canvasData: scene }, 'cover-v2')
    expect(composition.schemaVersion).toBe(SCHEMA_VERSION)
    expect(composition.canvasData.objects).toEqual(scene.objects)
  })

  it('reads the earliest bare scene', () => {
    const scene = sceneOf()
    expect(readComposition(scene, 'old').composition.canvasData.objects).toEqual(scene.objects)
  })

  it('normalises lowercase type names from earlier Fabric versions', () => {
    const { composition } = readComposition({ objects: [{ type: 'textbox', text: 'Hi' }] }, 'x')
    expect(composition.canvasData.objects[0].type).toBe('Textbox')
  })

  it('clamps effect values in old files instead of refusing them', () => {
    const scene = sceneOf()
    scene.objects[1].blurAmount = 900
    scene.objects[1].deteriorationAmount = 0.06000000001
    const [, path] = readComposition({ canvasData: scene }, 'x').composition.canvasData.objects
    expect(path.blurAmount).toBe(50)
    expect(path.deteriorationAmount).toBe(0.06)
  })

  it('drops images with dead blob: sources from old files and counts them', () => {
    const scene = sceneOf()
    scene.objects[0].src = 'blob:http://localhost/abc'
    const result = readComposition({ canvasData: scene }, 'x')
    expect(result.dropped).toBe(1)
    expect(result.composition.canvasData.objects).toHaveLength(scene.objects.length - 1)
  })

  it('refuses something that is not a scene', () => {
    expect(() => migrate({ hello: 'world' })).toThrow('This file isn’t a composition.')
    expect(() => migrate([1, 2])).toThrow(CompositionError)
  })
})

describe('summary', () => {
  it('describes the layers back to front without image or path data', () => {
    const { composition } = readComposition(doc(sceneOf()), 'x')
    const { summary } = composition
    expect(summary.artboard).toEqual({ width: 1000, height: 1000 })
    expect(summary.background).toBe('#111111')
    expect(summary.layerCount).toBe(6)
    expect(summary.fonts).toEqual(['Anton'])
    expect(summary.layers.map((l) => l.kind)).toEqual(['image', 'drawing', 'shape', 'shape', 'shape', 'text'])
    const text = summary.layers[5]
    expect(text.text).toMatchObject({ content: 'NIGHT DRIVE', fontFamily: 'Anton', fontSize: 120 })
    expect(text.locked).toBe(true)
    expect(text.effects).toMatchObject({ blurAmount: 4, deteriorationAmount: 0.06, overprintAmount: 50, inkStarveAmount: 40, inkSeed: 7 })
    expect(text.effects).not.toHaveProperty('inkRoller') // neutral, though Ink starve is on
    expect(summary.layers[3].hidden).toBe(true)
    expect(summary.layers[4].colors).toEqual(['#123456'])
    expect(summary.layers[0].effects).toMatchObject({ tintAmount: 50, tintColor: '#00ff00', tintInvert: true, ditherEnabled: true, ditherKnockout: true })
    expect(JSON.stringify(summary)).not.toContain(PIXEL_PNG.slice(30))
    expect(JSON.stringify(summary)).not.toContain('"Q"')
  })

  it('leaves out settings of effects that are off', () => {
    const scene = sceneOf()
    Object.assign(scene.objects[2], { overprintAmount: 10, inkRoller: 10, ditherPixelSize: 5 })
    const { composition } = readComposition(doc(scene), 'x')
    expect(composition.summary.layers[2].effects).toEqual({})
  })

  it('computes rotated bounds', () => {
    const { composition } = readComposition(doc({ objects: [{ type: 'Rect', left: 500, top: 500, width: 100, height: 100, strokeWidth: 0, angle: 90 }] }), 'x')
    expect(composition.summary.layers[0].bounds).toEqual({ left: 450, top: 450, width: 100, height: 100 })
  })

  it('is rebuilt on read: a stored summary that does not match is ignored', () => {
    const scene = sceneOf()
    const { composition } = readComposition(doc(scene, { summary: { layerCount: 99 } }), 'x')
    expect(composition.summary).toEqual(summarize(composition.canvasData))
  })
})

describe('document', () => {
  // jsdom never loads image elements, so the image is covered by the drift test instead.
  it('round-trips through the canvas', async () => {
    const source = quietCanvas()
    source.backgroundColor = '#222222'
    source.add(...everyObject().slice(1))
    const first = compositionFromCanvas(source as never, 'Night Drive')

    const target = quietCanvas()
    await target.loadFromJSON(first.canvasData) // restoreScene would wait on font stylesheets jsdom never loads
    const second = compositionFromCanvas(target as never, 'Night Drive')
    expect(second.canvasData).toEqual(first.canvasData)
    expect(second.summary).toEqual(first.summary)
  })
})
