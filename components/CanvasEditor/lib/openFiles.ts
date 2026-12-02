// Rules for the open files (tabs): names, the limit, and what becomes active
// after a close. Pure (no React, no Fabric) so it can be tested directly.

export const MAX_OPEN_FILES = 5
export const NAME_MAX = 60
const UNTITLED = 'Untitled'

/** The composition saved to an account that a file is linked to (saved-compositions). */
export type CompositionLink = {
  /** The composition's global id in the dmbk API. */
  id: string
  /** The account that owns it, so Save can tell another account's link without asking the API. */
  ownerId: string
  /** When the file was last saved to it (ms). */
  savedAt: number
}

export type FileMeta = {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** Absent for files never saved to an account, and in indexes written before links existed. */
  composition?: CompositionLink
}

/** A linked file changed (scene or name) since its last Save. */
export const hasUnsavedChanges = (meta: FileMeta) => !!meta.composition && meta.updatedAt > meta.composition.savedAt

/**
 * The list of open files, stored apart from their scenes so it can be read
 * without loading every scene (and, later, synced to an account).
 */
export type FileIndex = {
  version: 1
  order: string[]
  activeId: string
  files: Record<string, FileMeta>
}

/** "Untitled", or "Untitled N" with the lowest N not already taken. */
export function nextUntitledName(names: Iterable<string>): string {
  const taken = new Set(names)
  if (!taken.has(UNTITLED)) return UNTITLED
  for (let n = 2; ; n++) {
    const name = `${UNTITLED} ${n}`
    if (!taken.has(name)) return name
  }
}

/** "<name> copy", or "<name> copy N" with the lowest N not taken: a template's tab (saved-compositions). */
export function copyName(name: string, names: Iterable<string>): string {
  const taken = new Set(names)
  const base = `${name.trim().slice(0, NAME_MAX - 8).trim()} copy`
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`
    if (!taken.has(candidate)) return candidate
  }
}

/** Trims and caps a typed name; an empty result keeps `previous`. */
export function cleanName(input: string, previous: string): string {
  const name = input.trim().slice(0, NAME_MAX).trim()
  return name || previous
}

/** "cover-v2.json" → "cover-v2"; falls back to the next Untitled name. */
export function nameFromFilename(filename: string, existing: Iterable<string>): string {
  const stem = filename.replace(/\.json$/i, '')
  return cleanName(stem, nextUntitledName(existing))
}

/** A safe download filename for `name` with extension `ext` (no dot). */
export function downloadName(name: string, ext: string): string {
  const safe = name
    // Characters filesystems reject, and control characters.
    .replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    // No hidden files.
    .replace(/^\.+/, '-')
  return `${safe || UNTITLED}.${ext}`
}

export const canOpen = (openCount: number) => openCount < MAX_OPEN_FILES

/**
 * The order and active file after closing `closedId`. Closing the active file
 * activates its right neighbour, or its left one at the end. Closing the only
 * file asks for a new one (`replaceWithNew`), so one file is always open.
 */
export function afterClose(
  order: string[],
  activeId: string,
  closedId: string
): { order: string[]; activeId: string | null; replaceWithNew: boolean } {
  const index = order.indexOf(closedId)
  if (index === -1) return { order, activeId, replaceWithNew: false }
  const next = order.filter((id) => id !== closedId)
  if (!next.length) return { order: next, activeId: null, replaceWithNew: true }
  if (closedId !== activeId) return { order: next, activeId, replaceWithNew: false }
  return { order: next, activeId: next[Math.min(index, next.length - 1)], replaceWithNew: false }
}

export function newFileMeta(name: string, now: number, id: string): FileMeta {
  return { id, name, createdAt: now, updatedAt: now }
}
