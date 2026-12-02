import type { Canvas } from 'fabric'

import type { Thumbnail } from './save'

/*
 * A saved composition's thumbnail: the artboard at 256 px, WebP. Safari can't
 * encode WebP from a canvas (`toBlob` quietly returns PNG), so it falls back
 * to JPEG; the artboard is always opaque.
 */

export const THUMBNAIL_SIZE = 256

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/** The rendered artboard as a canvas element, now (so later edits don't reach it). */
export function thumbnailCanvas(canvas: Canvas): HTMLCanvasElement {
  // The backing store follows the on-screen size; Fabric's zoom maps the artboard onto it.
  return canvas.toCanvasElement(THUMBNAIL_SIZE / canvas.width)
}

export async function encodeThumbnail(element: HTMLCanvasElement): Promise<Thumbnail> {
  const webp = await toBlob(element, 'image/webp', 0.8)
  if (webp?.type === 'image/webp') return { blob: webp, type: 'image/webp' }
  const jpeg = await toBlob(element, 'image/jpeg', 0.85)
  if (!jpeg) throw new Error('Could not render the thumbnail')
  return { blob: jpeg, type: 'image/jpeg' }
}
