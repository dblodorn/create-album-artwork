import { z } from 'zod'

import {
  DEFAULT_TINT,
  EFFECT_KEYS,
  EFFECT_LABEL,
  EFFECT_RANGE,
  type EffectKey,
} from '@/components/CanvasEditor/lib/objectEffects'
import { ARTBOARD } from '@/components/CanvasEditor/lib/constants'

/*
 * The composition document, version 1 (openspec/specs/composition-schema).
 * This is the one definition: the editor validates with it, and
 * `public/schemas/composition/v1.json` is generated from it
 * (`npm run schema:composition`) for the dmbk API and any other reader.
 *
 * Every property except each object's `type` (and `text`, `src`, `path` where
 * they apply) is optional with Fabric 7.4's default, so a reader or a
 * generator can rely on the defaults and the editor still gets complete
 * objects back from `parse`. Unknown keys are dropped. Effect ranges come
 * from `EFFECT_RANGE`, so a slider change updates the schema.
 */

export const SCHEMA_VERSION = 1
export const NAME_MAX = 80
export const MAX_OBJECTS = 1000
/** About 20 MB of base64: a 2048 px PNG is far less. */
export const MAX_SRC_LENGTH = 20_000_000
export const TEXT_MAX = 10_000

/** Hex, rgb(a), hsl(a) or a named colour. */
export const COLOR_PATTERN = /^(#[0-9a-fA-F]{3,8}|(rgba?|hsla?)\([0-9.,%\s/+-]{1,60}\)|[a-zA-Z]{3,24})$/
/** An embedded image or an https URL; nothing that could run or reach a private network by scheme. */
export const IMAGE_SRC_PATTERN = /^(data:image\/(png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+|https:\/\/\S+)$/

const color = z.string().max(80).regex(COLOR_PATTERN)
const colorOrNone = z.union([z.literal(''), color])
const num = z.number()
const nonNegative = z.number().min(0)

const describe = <T extends z.ZodType>(schema: T, description: string) => schema.describe(description)

const effectDescription = (key: EffectKey) => {
  const { min, max, neutral } = EFFECT_RANGE[key]
  return `${EFFECT_LABEL[key]}: ${min}–${max}, neutral ${neutral}.`
}

const effectShape = Object.fromEntries(
  EFFECT_KEYS.map((key) => [
    key,
    describe(
      z.number().min(EFFECT_RANGE[key].min).max(EFFECT_RANGE[key].max).default(EFFECT_RANGE[key].neutral),
      effectDescription(key)
    ),
  ])
) as Record<EffectKey, z.ZodDefault<z.ZodNumber>>

export const ShadowSchema = z.object({
  type: z.literal('shadow').default('shadow'),
  color: color.default('rgb(0,0,0)'),
  blur: describe(nonNegative.default(0), 'Blur radius in artboard units.'),
  offsetX: num.default(0),
  offsetY: num.default(0),
  affectStroke: z.boolean().default(false),
  nonScaling: z.boolean().default(false),
})

/** Fabric's own properties shared by every object, with Fabric 7.4's defaults. */
const fabricBase = {
  version: z.string().max(20).optional(),
  originX: z.enum(['left', 'center', 'right']).default('center'),
  originY: z.enum(['top', 'center', 'bottom']).default('center'),
  left: describe(num.default(0), `Horizontal position of the origin point, in artboard units (the artboard is ${ARTBOARD}×${ARTBOARD}).`),
  top: describe(num.default(0), 'Vertical position of the origin point, in artboard units.'),
  width: describe(nonNegative.default(0), 'Unscaled width, in artboard units.'),
  height: describe(nonNegative.default(0), 'Unscaled height, in artboard units.'),
  fill: describe(colorOrNone.nullable().default('rgb(0,0,0)'), 'Fill colour; empty or null for none.'),
  stroke: describe(colorOrNone.nullable().default(null), 'Stroke colour; empty or null for none.'),
  strokeWidth: nonNegative.default(1),
  strokeDashArray: z.array(nonNegative).max(64).nullable().default(null),
  strokeLineCap: z.enum(['butt', 'round', 'square']).default('butt'),
  strokeDashOffset: num.default(0),
  strokeLineJoin: z.enum(['miter', 'round', 'bevel']).default('miter'),
  strokeUniform: z.boolean().default(false),
  strokeMiterLimit: nonNegative.default(4),
  scaleX: num.default(1),
  scaleY: num.default(1),
  angle: describe(num.default(0), 'Rotation in degrees, clockwise.'),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  opacity: z.number().min(0).max(1).default(1),
  shadow: ShadowSchema.nullable().default(null),
  visible: describe(z.boolean().default(true), 'False hides the layer: not drawn or exported.'),
  backgroundColor: colorOrNone.default(''),
  fillRule: z.enum(['nonzero', 'evenodd']).default('nonzero'),
  paintFirst: z.enum(['fill', 'stroke']).default('fill'),
  globalCompositeOperation: z.string().regex(/^[a-z-]{1,30}$/).default('source-over'),
  skewX: num.default(0),
  skewY: num.default(0),
}

/** The editor's own properties on every object: effects and the lock. */
const editorProps = {
  ...effectShape,
  tintColor: describe(color.default(DEFAULT_TINT), 'Tint colour.'),
  tintInvert: describe(z.boolean().default(false), 'Tint invert: black takes the colour instead of white.'),
  ditherEnabled: describe(z.boolean().default(false), 'Dither on or off.'),
  ditherKnockout: describe(z.boolean().default(false), 'Remove white: dithered white pixels become transparent.'),
  layerLocked: describe(z.boolean().default(false), 'Locked layers cannot be picked, moved or deleted on the canvas.'),
}

const object = <K extends string, T extends z.ZodRawShape>(type: K, shape: T, description: string, base = fabricBase) =>
  z.object({ type: z.literal(type), ...base, ...editorProps, ...shape }).describe(description)

const textStyle = z.record(
  z.string().max(40),
  z.union([z.string().max(200), z.number(), z.boolean(), z.null()])
)

export const TextboxSchema = object(
  'Textbox',
  {
    text: z.string().max(TEXT_MAX),
    fontSize: describe(z.number().gt(0).max(5000).default(40), 'In artboard units.'),
    fontWeight: z.union([z.string().max(20), z.number()]).default('normal'),
    fontFamily: describe(z.string().min(1).max(100).default('Times New Roman'), 'A Google Fonts family the editor offers, or a system font.'),
    fontStyle: z.enum(['normal', 'italic', 'oblique']).default('normal'),
    lineHeight: z.number().gt(0).max(20).default(1.16),
    charSpacing: describe(num.default(0), 'Letter spacing in thousandths of an em.'),
    textAlign: z.enum(['left', 'center', 'right', 'justify', 'justify-left', 'justify-center', 'justify-right']).default('left'),
    styles: z
      .array(z.object({ start: z.int().min(0), end: z.int().min(0), style: textStyle }))
      .max(TEXT_MAX)
      .default([]),
    pathStartOffset: num.default(0),
    pathSide: z.enum(['left', 'right']).default('left'),
    pathAlign: z.enum(['baseline', 'center', 'ascender', 'descender']).default('baseline'),
    underline: z.boolean().default(false),
    overline: z.boolean().default(false),
    linethrough: z.boolean().default(false),
    textBackgroundColor: colorOrNone.default(''),
    direction: z.enum(['ltr', 'rtl', 'inherit']).default('ltr'),
    textDecorationThickness: num.default(66.667),
    minWidth: nonNegative.default(20),
    splitByGrapheme: z.boolean().default(false),
  },
  'A text box. Width wraps the text; height follows it.'
)

export const ImageSchema = object(
  'Image',
  {
    src: describe(
      z.string().max(MAX_SRC_LENGTH).regex(IMAGE_SRC_PATTERN),
      'An embedded image (data:image/png|jpeg|webp|gif|avif;base64,…) or an https URL that sends Access-Control-Allow-Origin.'
    ),
    crossOrigin: z.enum(['anonymous', 'use-credentials']).nullable().default(null),
    cropX: nonNegative.default(0),
    cropY: nonNegative.default(0),
    filters: describe(z.array(z.unknown()).max(0).default([]), 'Unused: the editor applies its effects itself.'),
  },
  'A bitmap image. Width and height are its pixel size; scale sizes it on the artboard.',
  { ...fabricBase, strokeWidth: nonNegative.default(0) }
)

export const PathSchema = object(
  'Path',
  {
    path: describe(
      z.array(z.tuple([z.string().regex(/^[MLHVCSQTAZmlhvcsqtaz]$/)], num)).min(1).max(200_000),
      'SVG path commands, e.g. [["M", 0, 0], ["L", 10, 10]].'
    ),
  },
  'A freehand drawing.'
)

export const RectSchema = object('Rect', { rx: nonNegative.default(0), ry: nonNegative.default(0) }, 'A rectangle.')

export const CircleSchema = object(
  'Circle',
  {
    radius: nonNegative.default(0),
    startAngle: num.default(0),
    endAngle: num.default(360),
    counterClockwise: z.boolean().default(false),
  },
  'A circle.'
)

export const LineSchema = object(
  'Line',
  { x1: num.default(0), y1: num.default(0), x2: num.default(0), y2: num.default(0) },
  'A straight line, its end points relative to its centre.'
)

export const OBJECT_TYPES = ['Textbox', 'Image', 'Path', 'Rect', 'Circle', 'Line'] as const
export type ObjectType = (typeof OBJECT_TYPES)[number]

export const SceneObjectSchema = z.discriminatedUnion('type', [
  TextboxSchema,
  ImageSchema,
  PathSchema,
  RectSchema,
  CircleSchema,
  LineSchema,
])

export const SceneSchema = z
  .object({
    version: z.string().max(20).optional(),
    background: describe(color.optional(), 'The artboard background colour.'),
    objects: describe(z.array(SceneObjectSchema).max(MAX_OBJECTS), 'Layers, back to front.'),
  })
  .describe(`The scene on the ${ARTBOARD}×${ARTBOARD} artboard, as the editor's canvas serialises it.`)

export const LAYER_KINDS = ['text', 'image', 'drawing', 'shape'] as const

const bounds = z.object({ left: num, top: num, width: nonNegative, height: nonNegative })

export const SummaryLayerSchema = z.object({
  kind: z.enum(LAYER_KINDS),
  type: z.enum(OBJECT_TYPES),
  hidden: z.boolean(),
  locked: z.boolean(),
  bounds: describe(bounds, 'Axis-aligned bounds on the artboard, in artboard units.'),
  angle: num,
  opacity: z.number().min(0).max(1),
  colors: describe(z.array(color).max(8), 'Fill, stroke and tint colours in use.'),
  effects: describe(
    z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
    'The effect properties whose values are not neutral (settings of an effect that is off are left out).'
  ),
  text: z
    .object({
      content: z.string().max(TEXT_MAX),
      fontFamily: z.string(),
      fontSize: z.number(),
      fontWeight: z.union([z.string(), z.number()]),
      fontStyle: z.string(),
      textAlign: z.string(),
    })
    .optional(),
})

export const SummarySchema = z
  .object({
    artboard: z.object({ width: z.literal(ARTBOARD), height: z.literal(ARTBOARD) }),
    background: color.nullable(),
    layerCount: z.int().min(0),
    fonts: z.array(z.string()),
    layers: describe(z.array(SummaryLayerSchema).max(MAX_OBJECTS), 'Back to front.'),
  })
  .describe('Derived from the scene whenever the document is written; readers can use it without parsing the scene.')

export const NameSchema = z.string().trim().min(1).max(NAME_MAX)

export const CompositionSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    name: NameSchema,
    canvasData: SceneSchema,
    summary: SummarySchema,
  })
  .describe('An album-artwork composition: one artwork file from the editor.')

/** What a reader accepts: the stored summary is ignored and rebuilt, so it isn't checked. */
export const CompositionInputSchema = CompositionSchema.extend({ summary: z.unknown().optional() })

export type SceneObject = z.output<typeof SceneObjectSchema>
export type Scene = z.output<typeof SceneSchema>
export type Summary = z.output<typeof SummarySchema>
export type SummaryLayer = z.output<typeof SummaryLayerSchema>
export type Composition = z.output<typeof CompositionSchema>
