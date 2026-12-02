import type { Canvas } from 'fabric'

import { checkComposition, readComposition } from './validate'
import type { Composition } from './schema'

/*
 * Canvas ↔ composition document. Writing always validates and derives a fresh
 * summary, so every document the editor produces (Save JSON, Save) passes the
 * published schema.
 */

/** The active file's canvas as a validated composition named `name`. Throws a CompositionError if it doesn't validate. */
export function compositionFromCanvas(canvas: Canvas, name: string): Composition {
  const { composition } = readComposition({ schemaVersion: 1, name, canvasData: canvas.toJSON() }, name)
  return checkComposition(composition)
}

export const compositionJSON = (composition: Composition) => JSON.stringify(composition)
