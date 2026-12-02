import { EFFECT_KEYS, clampEffect } from '@/components/CanvasEditor/lib/objectEffects'
import { OBJECT_TYPES, SCHEMA_VERSION } from './schema'

/*
 * Brings every earlier form of a scene up to the current schemaVersion before
 * it is validated (composition-schema, "Versions migrate forward"):
 *   - a bare scene (`{ objects }`), the earliest exports;
 *   - `{ canvasData }`, Save JSON before schemaVersion existed (version 0);
 *   - each earlier schemaVersion, through MIGRATIONS.
 * A file is only ever written in the current version.
 */

export class CompositionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CompositionError'
  }
}

type Json = Record<string, unknown>
export type Migrated = { document: Json; dropped: number }

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Lowercase type names some earlier Fabric versions wrote, mapped to Fabric 7's. */
const TYPE_NAMES = new Map<string, string>(OBJECT_TYPES.map((t) => [t.toLowerCase(), t]))

/**
 * Version 0 → 1: the scene as Save JSON wrote it before this schema. Type
 * names are normalised, effect values clamped as the editor clamps them when
 * drawing, and images with dead `blob:` sources dropped (they can never load).
 */
function fromVersion0(scene: Json): Migrated {
  let dropped = 0
  const objects = (scene.objects as unknown[]).flatMap((object) => {
    if (!isObject(object)) return [object]
    if (typeof object.src === 'string' && object.src.startsWith('blob:')) {
      dropped++
      return []
    }
    const next: Json = { ...object }
    if (typeof next.type === 'string') next.type = TYPE_NAMES.get(next.type.toLowerCase()) ?? next.type
    for (const key of EFFECT_KEYS) if (key in next) next[key] = clampEffect(key, next[key])
    return [next]
  })
  return { document: { schemaVersion: 1, canvasData: { ...scene, objects } }, dropped }
}

/** `MIGRATIONS[n]` turns a version-n document into version n + 1. None yet past version 1. */
const MIGRATIONS: Record<number, (document: Json) => Json> = {}

export function migrate(input: unknown): Migrated {
  if (!isObject(input)) throw new CompositionError('This file isn’t a composition.')

  if ('schemaVersion' in input) {
    let version = input.schemaVersion
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      throw new CompositionError('This file’s schemaVersion isn’t a version number.')
    }
    if (version > SCHEMA_VERSION) {
      throw new CompositionError('This file was made by a newer version of the editor. Reload the page to update, then try again.')
    }
    let document = input
    while (version < SCHEMA_VERSION) {
      document = { ...MIGRATIONS[version](document), schemaVersion: version + 1 }
      version++
    }
    return { document, dropped: 0 }
  }

  const scene = isObject(input.canvasData) ? input.canvasData : input
  if (!Array.isArray(scene.objects)) throw new CompositionError('This file isn’t a composition.')
  return fromVersion0(scene)
}
