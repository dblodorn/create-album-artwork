import { EFFECT_KEYS, EFFECT_RANGE, INK_STARVE_SETTINGS } from '@/components/CanvasEditor/lib/objectEffects'
import { ARTBOARD } from '@/components/CanvasEditor/lib/constants'
import type { LayerKind } from '@/components/CanvasEditor/lib/layerLabel'
import type { ObjectType, Scene, SceneObject, Summary, SummaryLayer } from './schema'

/*
 * The machine-readable summary (composition-schema, "Machine-readable
 * summary"): derived from the scene every time a document is written, never
 * stored as the truth. Pure, so it runs the same in the editor and in tests.
 */

const KIND: Record<ObjectType, LayerKind> = {
  Textbox: 'text',
  Image: 'image',
  Path: 'drawing',
  Rect: 'shape',
  Circle: 'shape',
  Line: 'shape',
}

const ORIGIN = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 } as const

const round = (n: number) => Math.round(n * 10) / 10

/** Axis-aligned bounds of the object's (scaled, rotated) box. Skew is ignored. */
function boundsOf(o: SceneObject): SummaryLayer['bounds'] {
  const stroke = o.stroke && o.strokeWidth > 0 ? o.strokeWidth : 0
  const w = (o.width + stroke) * Math.abs(o.scaleX)
  const h = (o.height + stroke) * Math.abs(o.scaleY)
  const ox = ORIGIN[o.originX] * w
  const oy = ORIGIN[o.originY] * h
  const rad = (o.angle * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const corners = [
    [-ox, -oy],
    [w - ox, -oy],
    [w - ox, h - oy],
    [-ox, h - oy],
  ].map(([x, y]) => [o.left + x * cos - y * sin, o.top + x * sin + y * cos])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return { left: round(left), top: round(top), width: round(Math.max(...xs) - left), height: round(Math.max(...ys) - top) }
}

const isVisibleColor = (c: string | null | undefined): c is string =>
  !!c && c !== 'transparent' && !/,\s*0(\.0+)?\s*\)$/.test(c)

function colorsOf(o: SceneObject): string[] {
  const colors = new Set<string>()
  if (o.type !== 'Image' && isVisibleColor(o.fill)) colors.add(o.fill)
  if (o.strokeWidth > 0 && isVisibleColor(o.stroke)) colors.add(o.stroke)
  if (o.tintAmount > 0) colors.add(o.tintColor)
  return [...colors].slice(0, 8)
}

/** Effect properties that aren't neutral; an effect's settings only count while it's on. */
function effectsOf(o: SceneObject): SummaryLayer['effects'] {
  const effects: SummaryLayer['effects'] = {}
  const off = new Set<string>()
  if (o.deteriorationAmount === 0) off.add('overprintAmount')
  if (o.inkStarveAmount === 0) INK_STARVE_SETTINGS.forEach((k) => off.add(k))
  if (!o.ditherEnabled) off.add('ditherPixelSize')
  for (const key of EFFECT_KEYS) {
    if (!off.has(key) && o[key] !== EFFECT_RANGE[key].neutral) effects[key] = o[key]
  }
  if (o.tintAmount > 0) {
    effects.tintColor = o.tintColor
    if (o.tintInvert) effects.tintInvert = true
  }
  if (o.ditherEnabled) {
    effects.ditherEnabled = true
    if (o.ditherKnockout) effects.ditherKnockout = true
  }
  return effects
}

function layerOf(o: SceneObject): SummaryLayer {
  const layer: SummaryLayer = {
    kind: KIND[o.type],
    type: o.type,
    hidden: !o.visible,
    locked: o.layerLocked,
    bounds: boundsOf(o),
    angle: o.angle,
    opacity: o.opacity,
    colors: colorsOf(o),
    effects: effectsOf(o),
  }
  if (o.type === 'Textbox') {
    layer.text = {
      content: o.text,
      fontFamily: o.fontFamily,
      fontSize: o.fontSize,
      fontWeight: o.fontWeight,
      fontStyle: o.fontStyle,
      textAlign: o.textAlign,
    }
  }
  return layer
}

export function summarize(scene: Scene): Summary {
  const layers = scene.objects.map(layerOf)
  const fonts = [...new Set(scene.objects.flatMap((o) => (o.type === 'Textbox' ? [o.fontFamily] : [])))]
  return {
    artboard: { width: ARTBOARD, height: ARTBOARD },
    background: scene.background ?? null,
    layerCount: layers.length,
    fonts,
    layers,
  }
}
