import { expect, test, type Page } from '@playwright/test'

/** src/features/canvas/debug/installDebugHook.ts 가 붙이는 개발용 API 중 여기서 쓰는 부분 */
interface DrawingElement {
  id: string
  type: 'drawing'
  x: number
  y: number
  points: number[]
  stroke: string
  strokeWidth: number
}
interface PinlyDebugWindow {
  __pinly?: {
    doc(): { elements: (DrawingElement | { type: 'image' })[]; stage: { width: number } } | null
    viewport(): { x: number; y: number; scale: number } | null
    commits(): number
    stage(): {
      findOne(selector: string):
        | { listening(): boolean; getChildren(): unknown[]; hitStrokeWidth(): number }
        | undefined
    } | null
  }
}

/** 그린 선만. 샘플 캔버스에는 원고 이미지가 이미 들어 있다 */
/** 펜 프리셋 굵기 × 원고 폭 비례 (기준 폭 900px, 그보다 좁으면 1배) */
const penWidth = async (page: Page, preset: number) => {
  const stageWidth = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.doc()!.stage.width)
  return preset * Math.max(stageWidth / 900, 1)
}

const elements = (page: Page) =>
  page.evaluate(() =>
    (window as PinlyDebugWindow).__pinly!
      .doc()!
      .elements.filter((element): element is DrawingElement => element.type === 'drawing'),
  )
const commits = (page: Page) => page.evaluate(() => (window as PinlyDebugWindow).__pinly!.commits())
const viewport = (page: Page) =>
  page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!)
const draftLineCount = (page: Page) =>
  page.evaluate(
    () => (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.draft-layer')!.getChildren().length,
  )

/** 캔버스 안의 한 점 (컨테이너 기준 비율 → 페이지 좌표) */
async function at(page: Page, rx: number, ry: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  return { x: box.x + box.width * rx, y: box.y + box.height * ry }
}

/** 페이지 좌표 → stage 좌표 */
async function toStage(page: Page, point: { x: number; y: number }) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const v = await viewport(page)
  return { x: (point.x - box.x - v.x) / v.scale, y: (point.y - box.y - v.y) / v.scale }
}

async function drawLine(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
  await page.mouse.up()
}

const tool = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: '캔버스 툴' }).getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/projects/demo/canvases/sample')
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
})

test('펜으로 드래그하면 정수 좌표의 선 하나가 문서에 생기고, 그린 자리에 놓인다', async ({ page }) => {
  // given
  await tool(page, '그리기').click()
  const from = await at(page, 0.3, 0.3)
  const to = await at(page, 0.6, 0.55)
  const expectedStart = await toStage(page, from)

  // when
  await drawLine(page, from, to)

  // then
  const [line, ...rest] = await elements(page)
  expect(rest).toHaveLength(0)
  expect(line).toMatchObject({ type: 'drawing', stroke: '#EF4444' })
  // 기본 "얇게" = 4px × 원고 폭 비례
  expect(line.strokeWidth).toBeCloseTo(await penWidth(page, 4), 1)
  expect([line.x, line.y, ...line.points].every(Number.isInteger)).toBe(true)
  expect(Math.abs(line.x + line.points[0] - expectedStart.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(line.y + line.points[1] - expectedStart.y)).toBeLessThanOrEqual(1)
  expect(await draftLineCount(page)).toBe(0)
})

test('그리는 중에는 React 커밋이 0회, 손을 떼면 1회 (Phase 2 완료 기준)', async ({ page }) => {
  // given
  await tool(page, '그리기').click()
  const from = await at(page, 0.2, 0.5)
  const to = await at(page, 0.7, 0.4)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  const afterDown = await commits(page)

  // when — 그리는 중
  await page.mouse.move(to.x, to.y, { steps: 40 })
  const afterMoves = await commits(page)
  await page.mouse.up()
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  const afterUp = await commits(page)

  // then
  expect(afterMoves - afterDown).toBe(0)
  expect(afterUp - afterMoves).toBe(1)
})

test('펜 설정은 그리기 툴일 때만 보이고, 굵기 2종·색 8개 중 고른 것으로 그린다', async ({ page }) => {
  // given
  const picker = page.getByRole('group', { name: '펜 설정' })
  await expect(picker).toBeHidden()
  await page.keyboard.press('d')
  await expect(picker).toBeVisible()
  // 굵기 2 + 색 8 + 직접 선택 1 (Figma C2 `pen-options` 385×44)
  await expect(picker.getByRole('button')).toHaveText(Array(11).fill(''))
  const box = (await picker.boundingBox())!
  expect([box.width, box.height]).toEqual([385, 44])
  await expect(picker.getByRole('button', { name: '얇게' })).toHaveAttribute('aria-pressed', 'true')

  // when
  await picker.getByRole('button', { name: '초록' }).click()
  await picker.getByRole('button', { name: '굵게' }).click()
  await drawLine(page, await at(page, 0.3, 0.3), await at(page, 0.5, 0.6))

  // then
  await expect(picker.getByRole('button', { name: '초록' })).toHaveAttribute('aria-pressed', 'true')
  const [line] = await elements(page)
  expect(line).toMatchObject({ stroke: '#00AA3E' })
  expect(line.strokeWidth).toBeCloseTo(await penWidth(page, 12), 1)

  await page.keyboard.press('v')
  await expect(picker).toBeHidden()
})

test('직접 선택은 색상 선택기를 열고, HEX·색상 막대·채도 판으로 고른 색으로 그린다 (Figma C2)', async ({ page }) => {
  // given
  await page.keyboard.press('d')
  const pen = page.getByRole('group', { name: '펜 설정' })
  const custom = pen.getByRole('button', { name: '직접 선택' })
  const dialog = page.getByRole('dialog', { name: '색상 선택기' })

  // when
  await custom.click()

  // then — 펜 옵션 오른쪽 끝에 맞춰 8px 위에 뜬다
  await expect(dialog).toBeVisible()
  const penBox = (await pen.boundingBox())!
  const dialogBox = (await dialog.boundingBox())!
  expect(dialogBox.width).toBe(208)
  expect(Math.round(penBox.y - (dialogBox.y + dialogBox.height))).toBe(8)
  expect(Math.round(penBox.x + penBox.width - (dialogBox.x + dialogBox.width))).toBe(0)
  const hex = dialog.getByRole('textbox', { name: 'HEX 색상 코드' })
  await expect(hex).toHaveValue('#EF4444')

  // when — HEX 를 치면 바로 바뀌고, 프리셋이 아니면 직접 선택이 선택된다
  await hex.fill('e53935')

  // then
  await expect(custom).toHaveAttribute('aria-pressed', 'true')
  await expect(pen.getByRole('button', { name: '빨강' })).toHaveAttribute('aria-pressed', 'false')

  // when — 색상 막대 가운데(청록), 채도 판 오른쪽 위(가장 진한 색)
  const hue = dialog.getByRole('slider', { name: '색상' })
  const hueBox = (await hue.boundingBox())!
  await page.mouse.click(hueBox.x + hueBox.width / 2, hueBox.y + hueBox.height / 2)
  const sv = dialog.getByRole('slider', { name: '채도·밝기' })
  const svBox = (await sv.boundingBox())!
  // 모서리가 둥글어(8px) 맨 끝은 판 밖이다. 손잡이 반지름(6px) 안쪽이면 끝값으로 잡힌다
  await page.mouse.click(svBox.x + svBox.width - 4, svBox.y + 4)

  // then
  await expect(hex).toHaveValue('#00FFFF')

  // when — 키보드로 밝기를 10% 낮춘다
  await sv.press('Shift+ArrowDown')

  // then
  await expect(hex).toHaveValue('#00E6E6')

  // when — Esc 로 닫고 그린다
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await drawLine(page, await at(page, 0.3, 0.3), await at(page, 0.5, 0.6))

  // then
  const [line] = await elements(page)
  expect(line).toMatchObject({ stroke: '#00E6E6' })

  // when — 다시 열었다가 프리셋을 고르면 닫히고 프리셋이 선택된다
  await custom.click()
  await expect(dialog).toBeVisible()
  await pen.getByRole('button', { name: '파랑' }).click()

  // then
  await expect(dialog).toHaveCount(0)
  await expect(custom).toHaveAttribute('aria-pressed', 'false')

  // when — 바깥(캔버스)을 누르면 닫힌다
  await custom.click()
  await page.mouse.click((await at(page, 0.2, 0.2)).x, (await at(page, 0.2, 0.2)).y)

  // then
  await expect(dialog).toHaveCount(0)
})

test('클릭만 하면 점이 찍힌다', async ({ page }) => {
  // given
  await page.keyboard.press('d')
  const point = await at(page, 0.5, 0.5)

  // when
  await page.mouse.click(point.x, point.y)

  // then
  const [dot] = await elements(page)
  expect(dot.points).toEqual([0, 0, 0, 0])
})

test('굵기는 원고 기준이다 — 확대 배율이 달라도 같은 원고의 선은 같은 굵기다', async ({ page }) => {
  // given — 지금 배율에서 한 줄
  await page.keyboard.press('d')
  await drawLine(page, await at(page, 0.3, 0.4), await at(page, 0.6, 0.4))
  const before = (await viewport(page)).scale

  // when — 2배 가까이 확대하고 한 줄 더
  const center = await at(page, 0.5, 0.5)
  await page.mouse.move(center.x, center.y)
  await page.keyboard.down('Control')
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -120)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await viewport(page)).scale).toBeGreaterThan(before * 1.5)
  const after = (await viewport(page)).scale
  await drawLine(page, await at(page, 0.3, 0.6), await at(page, 0.6, 0.6))

  // then — 원고 굵기가 같다. 확대한 만큼 화면에서는 굵게 보인다
  const [first, second] = await elements(page)
  expect(first.strokeWidth).toBeCloseTo(await penWidth(page, 4), 1)
  expect(second.strokeWidth).toBe(first.strokeWidth)
  expect(second.strokeWidth * after).toBeGreaterThan(first.strokeWidth * before * 1.5)
})

test('10% 로 축소해도 얇은 선을 집을 수 있게 히트 폭을 화면 기준으로 맞춘다', async ({ page }) => {
  // given — 가는 선(4px) 하나
  await page.keyboard.press('d')
  await drawLine(page, await at(page, 0.3, 0.5), await at(page, 0.7, 0.5))

  // 10% 근처까지 축소하고 줌이 끝나기를 기다린다
  const center = await at(page, 0.5, 0.5)
  await page.mouse.move(center.x, center.y)
  await page.keyboard.down('Control')
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 120)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await viewport(page)).scale).toBeLessThan(0.15)
  await page.waitForFunction(
    () => (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.content-layer')!.listening(),
  )

  // then — 히트 폭이 화면 12px(선 양쪽 6px) 에 해당하도록 커졌다
  const scale = (await viewport(page)).scale
  await expect
    .poll(() =>
      page.evaluate(() => (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.drawing')!.hitStrokeWidth()),
    )
    .toBeCloseTo(12 / scale, 3)
})

test('D 단축키로 그리기 툴을 고르고, 지우개 툴은 없다', async ({ page }) => {
  await page.keyboard.press('d')
  await expect(tool(page, '그리기')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('e')
  await expect(tool(page, '그리기')).toHaveAttribute('aria-pressed', 'true')
})
