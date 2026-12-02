import type { z } from 'zod'

import { EFFECT_LABEL, EFFECT_RANGE } from '@/components/CanvasEditor/lib/objectEffects'
import { CompositionError, migrate } from './migrate'
import { CompositionInputSchema, CompositionSchema, MAX_OBJECTS, NAME_MAX, type Composition } from './schema'
import { summarize } from './summary'

/*
 * The one validator (composition-schema, "One validator for every entry
 * point"): Load JSON…, before saving to an account, and opening from one all
 * come through here. A refusal is a CompositionError whose message names the
 * first problem and where it is, e.g. "Layer 3 (text): blur must be 0–50".
 */

export { CompositionError }

const KINDS: Record<string, string> = {
  Textbox: 'text',
  Image: 'image',
  Path: 'drawing',
  Rect: 'shape',
  Circle: 'shape',
  Line: 'shape',
}

const COLOR_FIELDS = new Set([
  'fill', 'stroke', 'backgroundColor', 'textBackgroundColor', 'tintColor', 'color', 'background',
])

type Issue = z.core.$ZodIssue

const fieldLabel = (key: PropertyKey) =>
  typeof key === 'string' && key in EFFECT_LABEL ? EFFECT_LABEL[key as keyof typeof EFFECT_LABEL].toLowerCase() : String(key)

function locate(path: PropertyKey[], document: Record<string, unknown>): { where: string; rest: PropertyKey[] } {
  const [top, second, index, ...rest] = path
  if (top === 'canvasData' && second === 'objects' && typeof index === 'number') {
    const objects = (document.canvasData as { objects?: unknown[] } | undefined)?.objects
    const type = (objects?.[index] as { type?: unknown } | undefined)?.type
    const kind = typeof type === 'string' ? KINDS[type] : undefined
    return { where: kind ? `Layer ${index + 1} (${kind})` : `Layer ${index + 1}`, rest }
  }
  if (top === 'canvasData' && second === 'background') return { where: 'Background', rest: [] }
  if (top === 'canvasData' && second === 'objects') return { where: 'Layers', rest: [] }
  if (top === 'name') return { where: 'Name', rest: [] }
  return { where: path.length ? path.map(String).join('.') : 'The file', rest: [] }
}

function problem(issue: Issue, field: PropertyKey | undefined): string {
  const key = typeof field === 'string' ? field : undefined
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'is missing' : `must be ${issue.expected === 'array' ? 'a list' : `a ${issue.expected}`}`
    case 'too_small':
    case 'too_big': {
      if (key && key in EFFECT_RANGE) {
        const { min, max } = EFFECT_RANGE[key as keyof typeof EFFECT_RANGE]
        return `must be ${min}–${max}`
      }
      if (issue.origin === 'string') {
        return issue.code === 'too_small' ? 'can’t be empty' : `is too long (at most ${issue.maximum} characters)`
      }
      if (issue.origin === 'array') return `has too many items (at most ${issue.code === 'too_big' ? issue.maximum : ''})`
      return issue.code === 'too_small'
        ? `must be ${issue.inclusive === false ? 'more than' : 'at least'} ${issue.minimum}`
        : `must be ${issue.inclusive === false ? 'less than' : 'at most'} ${issue.maximum}`
    }
    case 'invalid_value':
      return `must be one of ${issue.values.map((v) => String(v)).join(', ')}`
    case 'invalid_format':
      if (key === 'src') return 'must be an embedded image (PNG, JPEG, WebP, GIF or AVIF) or an https URL'
      return key && COLOR_FIELDS.has(key) ? 'must be a colour' : 'isn’t in the right format'
    case 'invalid_union':
      return key && COLOR_FIELDS.has(key) ? 'must be a colour' : 'isn’t a valid value'
    default:
      return issue.message
  }
}

/** The first issue as one sentence, naming the layer and field. */
export function describeIssue(issue: Issue, document: Record<string, unknown>): string {
  const { where, rest } = locate(issue.path, document)
  if (issue.code === 'invalid_union' && 'discriminator' in issue && issue.discriminator === 'type') {
    const type = (issue.input as { type?: unknown } | undefined)?.type
    return `${where}: unknown layer type${typeof type === 'string' ? ` “${type}”` : ''}`
  }
  if (where === 'Layers' && issue.code === 'too_big') return `The scene has too many layers (at most ${MAX_OBJECTS})`
  if (where === 'Name' && (issue.code === 'too_small' || issue.code === 'too_big')) {
    return `The name must be 1–${NAME_MAX} characters`
  }
  const field = rest.length ? rest.map(fieldLabel).join('.') : ''
  const last = rest.length ? rest[rest.length - 1] : where === 'Background' ? 'background' : undefined
  return `${where}${field ? `: ${field}` : ''} ${problem(issue, typeof last === 'number' ? rest[0] : last)}`
}

function parse<T extends z.ZodType>(schema: T, document: Record<string, unknown>): z.output<T> {
  const result = schema.safeParse(document, { reportInput: true })
  if (!result.success) throw new CompositionError(describeIssue(result.error.issues[0], document))
  return result.data
}

export type ReadResult = {
  composition: Composition
  /** Images dropped because their blob: sources can't load (old files only). */
  dropped: number
}

/**
 * Migrates and validates any earlier or current form of a composition, with a
 * fresh summary. `fallbackName` names documents that carry none (old files).
 */
export function readComposition(input: unknown, fallbackName: string): ReadResult {
  const { document, dropped } = migrate(input)
  const name = typeof document.name === 'string' && document.name.trim() ? document.name : fallbackName
  const parsed = parse(CompositionInputSchema, { ...document, name })
  return { composition: { ...parsed, summary: summarize(parsed.canvasData) }, dropped }
}

/** Parses JSON text first; a file that isn't JSON is refused the same way. */
export function readCompositionText(text: string, fallbackName: string): ReadResult {
  let input: unknown
  try {
    input = JSON.parse(text)
  } catch {
    throw new CompositionError('This file isn’t JSON.')
  }
  return readComposition(input, fallbackName)
}

/** Strict check of a complete, current-version document, summary included: what a save uploads. */
export function checkComposition(document: unknown): Composition {
  if (typeof document !== 'object' || document === null) throw new CompositionError('This isn’t a composition.')
  return parse(CompositionSchema, document as Record<string, unknown>)
}
