import type { Page } from '@playwright/test'

import { expect, hook, test } from './fixtures'
import { objects, waitForObjects } from './helpers/canvas'
import { objectCenter } from './helpers/canvas'
import { addText } from './helpers/editor'
import { shortcut } from './helpers/keys'
import { RECT_SCENE, TEXT_SCENE } from './helpers/scenes'
import { readIndex } from './helpers/storage'
import { pages } from './pages'

// Specs: saved-compositions, open-files (links), app-menus (File menu). The
// dmbk API and the Space are the `dmbk` fixture's in-memory store.

/** File → Save (its name ends with the shortcut), not Save as… or Save JSON. */
const SAVE = /^Save(?! as| JSON)/
const saveAsDialog = (page: Page) => page.getByRole('dialog', { name: 'Save as' })
const savedMark = (page: Page) => pages(page).tabs.list.getByRole('img', { name: /^Saved to your account/ })

async function saveAs(page: Page, name?: string) {
  await pages(page).file.choose('Save as…')
  const dialog = saveAsDialog(page)
  await expect(dialog).toBeVisible()
  if (name !== undefined) await dialog.getByRole('textbox', { name: 'Name' }).fill(name)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
}

const linkOf = async (page: Page) => {
  const index = await readIndex(page)
  return index?.files[index.activeId]?.composition
}

test.describe('saved compositions: Save and Save as…', () => {
  test('Save as… creates a composition, renames and links the tab; Save updates it', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    const { tabs } = pages(page)
    await addText(page)

    await saveAs(page, 'Cover')
    await expect(page.getByText('Saved “Cover” to your account.')).toBeVisible()
    await expect(tabs.active).toHaveText('Cover')
    await expect(savedMark(page)).toHaveAccessibleName('Saved to your account')
    expect(dmbk.compositions.list().map((c) => c.name)).toEqual(['Cover'])
    const first = dmbk.compositions.list()[0]
    expect(first.document.canvasData.objects).toHaveLength(1)
    await expect.poll(() => linkOf(page)).toMatchObject({ id: first.id, ownerId: 'e2e-viewer' })
    // Only sizes go through /api/dmbk (the scene goes straight to storage, so no 4.5 MB limit), and
    // the thumbnail is WebP, or JPEG where this browser's canvas can't encode WebP (Safari on macOS;
    // WebKit on Linux can).
    const reserve = dmbk.calls.find((c) => c.operation === 'AlbumArtworkReserveSave')!.variables as Record<string, unknown>
    expect(Object.keys(reserve).sort()).toEqual(['byteSize', 'name', 'thumbnailByteSize', 'thumbnailType'])
    const encodesWebp = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 4
          canvas.toBlob((blob) => resolve(blob?.type === 'image/webp'), 'image/webp', 0.8)
        })
    )
    expect(reserve.thumbnailType).toBe(encodesWebp ? 'image/webp' : 'image/jpeg')

    // An edit marks the tab as changed; Save updates the same composition and clears it.
    await addText(page)
    await expect(savedMark(page)).toHaveAccessibleName('Saved to your account, with changes not saved yet')
    await pages(page).file.choose(SAVE)
    await expect.poll(() => dmbk.compositions.list()[0]?.document.canvasData.objects.length).toBe(2)
    expect(dmbk.compositions.list()).toHaveLength(1)
    expect(dmbk.compositions.list()[0].id).toBe(first.id)
    expect(dmbk.compositions.list()[0].updatedAt > first.updatedAt).toBe(true)
    await expect(savedMark(page)).toHaveAccessibleName('Saved to your account')

    // The link survives a reload.
    await page.reload()
    await expect.poll(() => hook(page, 'ready')).toBe(true)
    await expect(savedMark(page)).toHaveAccessibleName('Saved to your account')
    await pages(page).file.choose(SAVE)
    await expect(page.getByText('Saved “Cover” to your account.')).toBeVisible()
    expect(dmbk.compositions.list()).toHaveLength(1)
  })

  test('Save on an unlinked file asks for a name first; cancelling stores nothing', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)

    await pages(page).file.choose(SAVE)
    const dialog = saveAsDialog(page)
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Untitled')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(dmbk.compositions.list()).toEqual([])
    expect(dmbk.calls.filter((c) => c.operation.startsWith('AlbumArtwork'))).toEqual([])
    await expect(pages(page).tabs.active).toHaveText('Untitled')
    await expect(savedMark(page)).toHaveCount(0)

    await pages(page).file.choose(SAVE)
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled()
    await dialog.getByRole('textbox', { name: 'Name' }).fill('   ')
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
    await dialog.getByRole('textbox', { name: 'Name' }).fill('First')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => dmbk.compositions.list().map((c) => c.name)).toEqual(['First'])
  })

  test('Save as… branches off: the original stays, later Saves go to the new one', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)
    await saveAs(page, 'Night Drive')
    await expect.poll(() => dmbk.compositions.list().length).toBe(1)

    await addText(page)
    await saveAs(page, 'Night Drive alt')
    await expect.poll(() => dmbk.compositions.list().map((c) => c.name)).toEqual(['Night Drive', 'Night Drive alt'])
    const [original, alt] = dmbk.compositions.list()
    expect(original.document.canvasData.objects).toHaveLength(1)
    expect(alt.document.canvasData.objects).toHaveLength(2)
    await expect(pages(page).tabs.active).toHaveText('Night Drive alt')

    await addText(page)
    await pages(page).file.choose(SAVE)
    await expect.poll(() => dmbk.compositions.list()[1].document.canvasData.objects.length).toBe(3)
    expect(dmbk.compositions.list()[0].document.canvasData.objects).toHaveLength(1)
  })

  test('a failed upload or a refused finalize keeps everything as it was', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)
    await saveAs(page, 'Kept')
    await expect.poll(() => dmbk.compositions.list().length).toBe(1)

    // Save: the upload fails. The composition keeps its scene.
    await addText(page)
    dmbk.compositions.failUploads()
    await pages(page).file.choose(SAVE)
    await expect(page.getByText('Couldn\'t save “Kept” to your account. It\'s still kept in this browser.')).toBeVisible()
    expect(dmbk.compositions.list()[0].document.canvasData.objects).toHaveLength(1)
    await expect(savedMark(page)).toHaveAccessibleName('Saved to your account, with changes not saved yet')
    dmbk.compositions.failUploads(false)

    // Save as…: finalize refuses. The tab keeps its name and link.
    dmbk.compositions.failNext('AlbumArtworkFinalizeSave', 422, 'invalid', 'Layer 1 (text): blur must be 0–50')
    await saveAs(page, 'Never')
    await expect(page.getByText('Couldn\'t save “Never”: Layer 1 (text): blur must be 0–50')).toBeVisible()
    await expect(pages(page).tabs.active).toHaveText('Kept')
    expect((await linkOf(page))?.id).toBe(dmbk.compositions.list()[0].id)
    expect(dmbk.compositions.list().map((c) => c.name)).toEqual(['Kept'])
    expect(await objects(page)).toHaveLength(2)
  })

  test('Save on a deleted composition asks for a name, as Save as…', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)
    await saveAs(page, 'Gone')
    await expect.poll(() => dmbk.compositions.list().length).toBe(1)
    dmbk.compositions.failNext('AlbumArtworkReserveSave', 404, 'not_found')

    await pages(page).file.choose(SAVE)
    await expect(saveAsDialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue('Gone')
    await expect(savedMark(page)).toHaveCount(0)
  })

  test('signed out: Save and Save as… are disabled and say to sign in', async ({ page, app, session }) => {
    await session('signed-out')
    await app.open()
    await waitForObjects(page, 0)
    const { file } = pages(page)
    await file.open()
    await expect(file.item(SAVE)).toBeDisabled()
    await expect(file.item('Save as…')).toBeDisabled()
    await expect(page.getByRole('menu').getByText('Sign in to save to your account.')).toBeVisible()
    await expect(file.item('Save JSON')).toBeEnabled()
    await expect(file.item('Load JSON…')).toBeEnabled()
  })
})

const openDialog = (page: Page) => page.getByRole('dialog', { name: 'Open from your account' })
const row = (page: Page, name: string) => openDialog(page).getByRole('listitem', { name })
const doc = (name: string, canvasData: object = TEXT_SCENE) => ({ schemaVersion: 1, name, canvasData })

async function openFromAccount(page: Page) {
  await pages(page).file.choose('Open…')
  await expect(openDialog(page)).toBeVisible()
}

test.describe('saved compositions: Open…', () => {
  test('lists the account’s compositions newest first; empty and failing lists say so', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await openFromAccount(page)
    await expect(openDialog(page).getByText('No saved compositions yet.')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(openDialog(page)).toBeHidden()

    dmbk.compositions.seed(doc('Older'))
    dmbk.compositions.seed(doc('Newer'))
    await openFromAccount(page)
    const rows = openDialog(page).getByRole('listitem')
    await expect(rows).toHaveCount(2)
    expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(['Newer', 'Older'])
    await page.keyboard.press('Escape')

    dmbk.compositions.failNext('AlbumArtworkCompositions', 502, 'upstream')
    await openFromAccount(page)
    await expect(openDialog(page).getByText("Couldn't load your saved compositions.")).toBeVisible()
    await openDialog(page).getByRole('button', { name: 'Retry' }).click()
    await expect(openDialog(page).getByRole('listitem')).toHaveCount(2)
  })

  test('Open adds a linked tab, or switches to the one already open', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    const id = dmbk.compositions.seed(doc('Night Drive'))
    await openFromAccount(page)
    await row(page, 'Night Drive').getByRole('button', { name: 'Open Night Drive' }).click()
    await expect(openDialog(page)).toBeHidden()
    const { tabs } = pages(page)
    await expect(tabs.all).toHaveText(['Untitled', 'Night Drive'])
    await expect(tabs.active).toHaveText('Night Drive')
    await waitForObjects(page, 1)
    expect((await objects(page))[0].text).toBe('WORN')
    expect(await hook(page, 'undoLabel')).toBeNull()
    await expect.poll(() => linkOf(page)).toMatchObject({ id, ownerId: 'e2e-viewer' })

    await tabs.tab('Untitled').click()
    await openFromAccount(page)
    await row(page, 'Night Drive').getByRole('button', { name: 'Open Night Drive' }).click()
    await expect(tabs.all).toHaveText(['Untitled', 'Night Drive'])
    await expect(tabs.active).toHaveText('Night Drive')
  })

  test('Use as template opens an unlinked copy; its first Save makes a new composition', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    dmbk.compositions.seed(doc('Night Drive'))
    await openFromAccount(page)
    await row(page, 'Night Drive').getByRole('button', { name: 'Use Night Drive as a template' }).click()
    await expect(pages(page).tabs.active).toHaveText('Night Drive copy')
    await waitForObjects(page, 1)
    await expect(savedMark(page)).toHaveCount(0)

    await addText(page)
    await pages(page).file.choose(SAVE)
    const dialog = saveAsDialog(page)
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Night Drive copy')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => dmbk.compositions.list().map((c) => c.name)).toEqual(['Night Drive', 'Night Drive copy'])
    expect(dmbk.compositions.list()[0].document.canvasData.objects).toHaveLength(1)
    expect(dmbk.compositions.list()[1].document.canvasData.objects).toHaveLength(2)
  })

  test('a stored composition that fails validation opens nothing and says why', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    const broken = { ...RECT_SCENE, objects: [{ ...RECT_SCENE.objects[0], blurAmount: 900 }] }
    dmbk.compositions.seed(doc('Broken', broken))
    await openFromAccount(page)
    await row(page, 'Broken').getByRole('button', { name: 'Open Broken' }).click()
    await expect(page.getByText("Couldn't open “Broken”: Layer 1 (shape): blur must be 0–50")).toBeVisible()
    await expect(pages(page).tabs.all).toHaveText(['Untitled'])
  })

  test('rename and delete; deleting an open composition unlinks its tab', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    dmbk.compositions.seed(doc('Night Drive'))
    await openFromAccount(page)
    await row(page, 'Night Drive').getByRole('button', { name: 'Rename Night Drive' }).click()
    await openDialog(page).getByRole('textbox', { name: 'New name for Night Drive' }).fill('Day Drive')
    await openDialog(page).getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(row(page, 'Day Drive')).toBeVisible()
    expect(dmbk.compositions.list().map((c) => c.name)).toEqual(['Day Drive'])

    await row(page, 'Day Drive').getByRole('button', { name: 'Open Day Drive' }).click()
    await expect(savedMark(page)).toHaveCount(1)
    await openFromAccount(page)
    await row(page, 'Day Drive').getByRole('button', { name: 'Delete Day Drive' }).click()
    await openDialog(page).getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(row(page, 'Day Drive')).toHaveCount(0)
    expect(dmbk.compositions.list()).toEqual([])
    await page.keyboard.press('Escape')
    await expect(savedMark(page)).toHaveCount(0)
    await waitForObjects(page, 1)

    await pages(page).file.choose(SAVE)
    await expect(saveAsDialog(page)).toBeVisible()
  })

  test('at five open files, Open… is disabled; signed out, it says to sign in', async ({ page, app, session }) => {
    await session('signed-in')
    await app.open()
    const { file } = pages(page)
    for (let i = 0; i < 4; i++) await file.choose('New')
    await file.open()
    await expect(file.item('Open…')).toBeDisabled()
    await file.close()
  })

  test('signed out: Open… is disabled and says to sign in', async ({ page, app, session }) => {
    await session('signed-out')
    await app.open()
    const { file } = pages(page)
    await file.open()
    await expect(file.item('Open…')).toBeDisabled()
    await expect(page.getByRole('menu').getByText('Sign in to open from your account.')).toBeVisible()
  })
})

test.describe('saved compositions: file shortcuts', () => {
  test('⌘S saves while editing text, ending the edit first', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)
    await saveAs(page, 'Cover')
    await expect.poll(() => dmbk.compositions.list().length).toBe(1)

    const p = await objectCenter(page, 0)
    await page.mouse.dblclick(p.x, p.y)
    await page.keyboard.press('End')
    await page.keyboard.type('!!')
    await shortcut(page, 'Mod+S')
    await expect.poll(() => dmbk.compositions.list()[0].document.canvasData.objects[0].text).toBe('Text!!')
    expect(await hook(page, 'undoLabel')).toBe('Edit Text')
  })

  test('⇧⌘S asks for a name; ⌘S does nothing while a dialog is open', async ({ page, app, session, dmbk }) => {
    await session('signed-in')
    await app.open()
    await addText(page)
    await shortcut(page, 'Mod+Shift+S')
    const dialog = saveAsDialog(page)
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Untitled')
    await shortcut(page, 'Mod+S')
    await expect(dialog).toBeVisible()
    expect(dmbk.calls).toEqual([])
    await dialog.getByRole('button', { name: 'Cancel' }).click()

    await shortcut(page, 'Mod+O')
    await expect(openDialog(page)).toBeVisible()
  })

  test('signed out, ⌘S and ⌘O say to sign in; at five files ⌘O says so', async ({ page, app, session }) => {
    await session('signed-out')
    await app.open()
    await shortcut(page, 'Mod+S')
    await expect(page.getByText('Sign in to save to your account. Save JSON in the File menu works without an account.')).toBeVisible()
    await shortcut(page, 'Mod+O')
    await expect(page.getByText(/^Sign in to open compositions saved to your account/)).toBeVisible()
    await expect(saveAsDialog(page)).toHaveCount(0)
    await expect(openDialog(page)).toHaveCount(0)
  })

  test('at five open files, ⌘O says so and opens nothing', async ({ page, app, session }) => {
    await session('signed-in')
    await app.open()
    for (let i = 0; i < 4; i++) await pages(page).file.choose('New')
    await shortcut(page, 'Mod+O')
    await expect(page.getByText('5 files are open, the most at once. Close one to open another.').last()).toBeVisible()
    await expect(openDialog(page)).toHaveCount(0)
  })

  test('the File menu shows the shortcuts', async ({ page, app, session }) => {
    await session('signed-in')
    await app.open()
    const { file } = pages(page)
    await file.open()
    for (const [item, key] of [[SAVE, 'S'], [/^Save as…/, 'S'], [/^Open…/, 'O']] as const) {
      await expect(file.item(item)).toContainText(new RegExp(`(⌘|Ctrl\\+)(Shift\\+)?${key}|⇧⌘${key}`))
    }
  })
})
