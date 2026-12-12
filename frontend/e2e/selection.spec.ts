import { expect, test, type Page } from '@playwright/test'

interface Element {
  id: string
  type: string
  x: number
  y: number
  width?: number
  height?: number
}
interface KonvaNode {
  id(): string
  findOne(selector: string): KonvaNode | undefined
  getClientRect(): { x: number; y: number; width: number; height: number }
  nodes(): KonvaNode[]
}
interface PinlyDebugWindow {
  __pinly?: {
    doc(): { stage: { width: number; height: number }; elements: Element[] } | null
    viewport(): { x: number; y: number; scale: number } | null
    stage(): KonvaNode | null
  }
}

const doc = (page: Page) => page.evaluate(() => (window as PinlyDebugWindow).__pinly!.doc()!)
const ofType = async (page: Page, type: string) => (await doc(page)).elements.filter((e) => e.type === type)

/** 선택 테두리가 붙은 요소들 */
const selectedIds = (page: Page) =>
  page.evaluate(() =>
    (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.selection')!.nodes().map((node) => node.id()),
  )

async function ready(page: Page) {
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
}

/** 캔버스 컨테이너 기준 좌표 → 페이지 좌표 */
async function at(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  return { x: box.x + x, y: box.y + y }
}

/** stage 좌표 → 페이지 좌표 */
async function toPage(page: Page, point: { x: number; y: number }) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const v = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!)
  return { x: box.x + v.x + point.x * v.scale, y: box.y + v.y + point.y * v.scale }
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
}

async function upload(page: Page, width: number, height: number) {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')!
      context.fillStyle = '#4a90d9'
      context.fillRect(0, 0, w, h)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height],
  )
  const count = (await ofType(page, 'image')).length + 1
  const chooser = page.waitForEvent('filechooser')
  const dropzone = page.getByTestId('canvas-dropzone')
  if (await dropzone.count()) await dropzone.getByRole('button').click()
  else {
    await page.getByRole('toolbar', { name: '캔버스 툴' }).getByRole('button', { name: '이미지' }).click()
    await page.getByRole('dialog', { name: '참고 이미지 올리기' }).getByRole('button', { name: '파일에서 선택' }).click()
  }
  await (await chooser).setFiles({ name: 'art.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await page.waitForFunction(
    (count) =>
      ((window as PinlyDebugWindow).__pinly!.stage() as unknown as { find(s: string): unknown[] }).find('.image')
        .length >= count,
    count,
  )
}

/** 모서리 손잡이 가운데 (캔버스 컨테이너 기준), 회전·변 손잡이가 보이는지 */
const handles = (page: Page) =>
  page.evaluate(() => {
    const selection = (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.selection')!
    const visible = (name: string) =>
      (selection.findOne(name) as unknown as { visible(): boolean } | undefined)?.visible() ?? false
    const rect = selection.findOne('.bottom-right')!.getClientRect()
    return {
      corner: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      cornerVisible: visible('.bottom-right'),
      rotater: visible('.rotater'),
      side: visible('.middle-right'),
    }
  })

/** 참고 이미지를 올리고 그 가운데 (페이지 좌표). 올린 직후 선택돼 있다 */
async function uploadReference(page: Page, width: number, height: number) {
  await upload(page, width, height)
  const [, reference] = await ofType(page, 'image')
  await expect.poll(() => selectedIds(page)).toEqual([reference.id])
  return {
    reference,
    center: await toPage(page, { x: reference.x + reference.width! / 2, y: reference.y + reference.height! / 2 }),
  }
}

/** 원고 가운데 (페이지 좌표) */
async function artworkCenter(page: Page) {
  const [artwork] = await ofType(page, 'image')
  return toPage(page, { x: artwork.x + artwork.width! / 2, y: artwork.y + artwork.height! / 2 })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/projects/demo/canvases/demo')
  await ready(page)
  await upload(page, 400, 300)
  // 원고를 올리면 핀 툴로 바뀐다. 선택 툴로 돌린다
  await page.keyboard.press('v')
})

test('이미지를 눌러 선택하고 Delete 로 지운 뒤 다시 올리면 새 원고가 된다 (교체)', async ({ page }) => {
  // when
  const center = await artworkCenter(page)
  await page.mouse.click(center.x, center.y)

  // then
  const [artwork] = await ofType(page, 'image')
  expect(await selectedIds(page)).toEqual([artwork.id])

  // when
  await page.keyboard.press('Delete')

  // then
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()

  // when
  await upload(page, 600, 500)

  // then — 새 이미지가 원고가 되어 판 크기를 다시 정한다
  expect((await doc(page)).stage).toMatchObject({ width: 600, height: 500 })
  expect(await ofType(page, 'image')).toEqual([expect.objectContaining({ x: 0, y: 0, width: 600 })])
})

test('원고는 끌어도 움직이지 않고, 선택하면 테두리만 보이고 크기 손잡이가 없다', async ({ page }) => {
  // given
  const center = await artworkCenter(page)

  // when
  await drag(page, center, { x: center.x + 50, y: center.y + 30 })

  // then
  const [artwork] = await ofType(page, 'image')
  expect(artwork).toMatchObject({ x: 0, y: 0, width: 400, height: 300 })
  expect(await selectedIds(page)).toEqual([artwork.id])
  expect((await handles(page)).cornerVisible).toBe(false)
  expect((await doc(page)).stage).toMatchObject({ width: 400, height: 300 })
})

test('참고 이미지를 끌어서 옮기고, 되돌리기 한 번에 제자리로 온다', async ({ page }) => {
  // given
  const { reference, center } = await uploadReference(page, 200, 100)
  const scale = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!.scale)

  // when
  await drag(page, center, { x: center.x + 50, y: center.y + 30 })

  // then
  const [artwork, moved] = await ofType(page, 'image')
  expect(artwork).toMatchObject({ x: 0, y: 0 })
  expect(moved.x - reference.x).toBeCloseTo(50 / scale, 0)
  expect(moved.y - reference.y).toBeCloseTo(30 / scale, 0)

  // when
  await page.keyboard.press('Control+KeyZ')

  // then
  expect((await ofType(page, 'image'))[1]).toMatchObject({ x: reference.x, y: reference.y })
})

test('모서리 손잡이로 참고 이미지 크기를 비율을 지켜 바꾼다', async ({ page }) => {
  // given
  const { reference } = await uploadReference(page, 200, 100)
  const { corner } = await handles(page)

  // when
  const from = await at(page, corner.x, corner.y)
  await drag(page, from, { x: from.x + 100, y: from.y + 50 })

  // then
  const [, resized] = await ofType(page, 'image')
  expect(resized.width! * ((resized as { scaleX?: number }).scaleX ?? 1)).toBeGreaterThan(reference.width!)
  const ratio = (resized.height! * ((resized as { scaleY?: number }).scaleY ?? 1)) /
    (resized.width! * ((resized as { scaleX?: number }).scaleX ?? 1))
  expect(ratio).toBeCloseTo(0.5, 1)
  await expect.poll(() => selectedIds(page)).toEqual([resized.id])
})

test('Shift 를 누른 채 모서리를 끌면 비율을 풀고, 회전·변 손잡이는 없다', async ({ page }) => {
  // given
  await uploadReference(page, 200, 100)
  const { corner, rotater, side } = await handles(page)
  expect(rotater).toBe(false)
  expect(side).toBe(false)

  // when
  const from = await at(page, corner.x, corner.y)
  await page.keyboard.down('Shift')
  await drag(page, from, { x: from.x + 120, y: from.y + 5 })
  await page.keyboard.up('Shift')

  // then
  const [, resized] = await ofType(page, 'image')
  const ratio = (resized.height! * ((resized as { scaleY?: number }).scaleY ?? 1)) /
    (resized.width! * ((resized as { scaleX?: number }).scaleX ?? 1))
  expect(ratio).toBeLessThan(0.4)
})

test('빈 곳에서 끌면 범위에 걸친 선만 골라지고, Delete 로 한꺼번에 지운다', async ({ page }) => {
  // given — 원고 왼쪽 빈 곳에 가로선 두 개
  await page.keyboard.press('d')
  await drag(page, await at(page, 40, 100), await at(page, 200, 100))
  await drag(page, await at(page, 40, 160), await at(page, 200, 160))
  await page.keyboard.press('v')

  // when — 두 선의 오른쪽 끝에만 걸치게 끈다
  await drag(page, await at(page, 150, 60), await at(page, 230, 200))

  // then
  const lines = await ofType(page, 'drawing')
  expect((await selectedIds(page)).sort()).toEqual(lines.map((line) => line.id).sort())

  // when
  await page.keyboard.press('Backspace')

  // then
  expect(await ofType(page, 'drawing')).toHaveLength(0)
  expect(await ofType(page, 'image')).toHaveLength(1)
})

test('선을 눌러 고르고 Shift 로 더하며, Esc 로 선택을 푼다', async ({ page }) => {
  // given
  await page.keyboard.press('d')
  await drag(page, await at(page, 40, 100), await at(page, 200, 100))
  await drag(page, await at(page, 40, 160), await at(page, 200, 160))
  await page.keyboard.press('v')
  const [first, second] = await ofType(page, 'drawing')

  // when
  const onFirst = await at(page, 120, 100)
  await page.mouse.click(onFirst.x, onFirst.y)
  const onSecond = await at(page, 120, 160)
  await page.keyboard.down('Shift')
  await page.mouse.click(onSecond.x, onSecond.y)
  await page.keyboard.up('Shift')

  // then
  expect(await selectedIds(page)).toEqual([first.id, second.id])

  // when
  await page.keyboard.press('Escape')

  // then
  expect(await selectedIds(page)).toEqual([])
})

test('그리기 툴에서는 이미지를 눌러도 선택되지 않고 선이 그려진다', async ({ page }) => {
  // when
  await page.keyboard.press('d')
  const center = await artworkCenter(page)
  await page.mouse.click(center.x, center.y)

  // then
  expect(await ofType(page, 'drawing')).toHaveLength(1)
  expect(await selectedIds(page)).toEqual([])
})
