import { Circle, FabricImage, Line, Path, Rect, Shadow, StaticCanvas, Textbox } from 'fabric'

import { installLayerLock } from '@/components/CanvasEditor/lib/layerLock'
import { installObjectEffects } from '@/components/CanvasEditor/lib/objectEffects'

/** Test-only helpers: one of each object type the editor creates, as Fabric serialises them. */

export const PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

export function imageObject(src = PIXEL_PNG) {
  const el = document.createElement('img')
  el.src = src
  return new FabricImage(el, { left: 500, top: 500, scaleX: 2, scaleY: 2 })
}

/** Every editor object type, the text with every effect away from neutral and locked. */
export function everyObject() {
  installObjectEffects()
  installLayerLock()
  const text = new Textbox('NIGHT DRIVE', {
    left: 500,
    top: 200,
    width: 600,
    fontFamily: 'Anton',
    fontSize: 120,
    textAlign: 'center',
    fill: '#ffffff',
    shadow: new Shadow({ color: 'rgba(0,0,0,0.5)', blur: 10, offsetX: 4, offsetY: 4 }),
  })
  text.setSelectionStyles({ fill: '#ff0000' }, 0, 5)
  text.set({
    blurAmount: 4,
    deteriorationAmount: 0.06,
    overprintAmount: 50,
    inkStarveAmount: 40,
    inkSeed: 7,
    layerLocked: true,
  } as never)
  const image = imageObject()
  image.set({ tintAmount: 50, tintColor: '#00ff00', tintInvert: true, ditherEnabled: true, ditherKnockout: true, noiseAmount: 20 } as never)
  return [
    image,
    new Path('M 0 0 L 10 10 Q 20 20 30 0', { stroke: '#000000', fill: '', strokeWidth: 3 }),
    new Rect({ left: 100, top: 100, width: 200, height: 100, rx: 4, fill: 'rgba(255, 255, 255, 0.0)', stroke: '#000000' }),
    new Circle({ left: 800, top: 800, radius: 100, angle: 45, visible: false }),
    new Line([250, 500, 750, 500], { stroke: '#123456', strokeWidth: 4 }),
    text,
  ]
}

/** A canvas that never paints: jsdom can't run the effect render path (no DOMMatrix). */
export function quietCanvas() {
  const canvas = new StaticCanvas(undefined, { width: 1000, height: 1000, renderOnAddRemove: false })
  canvas.requestRenderAll = () => {}
  canvas.renderAll = () => {}
  return canvas
}

export function sceneOf(objects = everyObject(), background = '#111111') {
  const canvas = quietCanvas()
  canvas.backgroundColor = background
  canvas.add(...objects)
  // Through JSON, as a saved file is: keys Fabric leaves undefined (e.g. Textbox.path) disappear.
  return JSON.parse(JSON.stringify(canvas.toJSON())) as { objects: Record<string, unknown>[]; background?: string; version?: string }
}
