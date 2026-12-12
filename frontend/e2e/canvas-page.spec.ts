import { expect, test } from '@playwright/test'

/** src/features/canvas/debug/installDebugHook.ts 가 붙이는 개발용 API 중 여기서 쓰는 부분 */
interface PinlyDebugWindow {
  __pinly?: {
    doc(): { stage: { width: number; height: number } } | null
    stage(): { findOne(selector: string): { visible(): boolean } | undefined } | null
    bench(runs?: number): { nodes: number; msPerDraw: number } | null
  }
}

test('루트로 들어오면 데모 캔버스로 이동해 드롭존을 보여주고, 툴바는 선택·손만 쓸 수 있으며 아트보드는 숨긴다', async ({ page }) => {
  // when
  await page.goto('/')

  // then
  await expect(page).toHaveURL(/\/projects\/demo\/canvases\/demo$/)
  await expect(page.getByRole('heading', { name: '괜멋꿈' })).toBeVisible()
  await expect(page.getByTestId('canvas-dropzone')).toHaveText('피드백 받을 이미지를 끌어다 놓거나 클릭해 올려 주세요')
  // 원고가 없으면 툴바는 보이되 핀·그리기·이미지는 비활성 (PRD 4.8)
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })
  for (const name of ['선택', '손']) await expect(toolbar.getByRole('button', { name })).toBeEnabled()
  for (const name of ['핀', '그리기', '이미지']) await expect(toolbar.getByRole('button', { name })).toBeDisabled()
  // 레이어마다 <canvas> 가 하나씩 생긴다 (artboard·content·draft·ui)
  await expect(page.getByTestId('canvas-stage').locator('canvas')).toHaveCount(4)

  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
  const state = await page.evaluate(() => {
    const pinly = (window as PinlyDebugWindow).__pinly!
    return {
      stage: pinly.doc()?.stage,
      artboardVisible: pinly.stage()?.findOne('.artboard')?.visible(),
      bench: pinly.bench(5),
    }
  })
  expect(state.stage).toMatchObject({ width: 1920, height: 1080 })
  expect(state.artboardVisible).toBe(false)
  expect(state.bench?.nodes).toBeGreaterThanOrEqual(1)
})

test('없는 캔버스 주소는 재시도 없이 바로 안내한다', async ({ page }) => {
  // when
  await page.goto('/projects/demo/canvases/nope')

  // then
  await expect(page.getByRole('alert')).toHaveText('캔버스를 찾을 수 없어요. 주소를 확인해 주세요.', {
    timeout: 2000,
  })
})

test('빈 캔버스에서는 그리기·이미지 단축키가 동작하지 않고, 손 툴 단축키는 동작한다', async ({ page }) => {
  // given
  await page.goto('/projects/demo/canvases/demo')
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()

  // when
  await page.keyboard.press('d')
  await page.keyboard.press('i')

  // then
  await expect(page.getByRole('group', { name: '펜 설정' })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: '참고 이미지 올리기' })).toHaveCount(0)

  // when
  await page.keyboard.press('h')

  // then
  await expect(
    page.getByRole('toolbar', { name: '캔버스 툴' }).getByRole('button', { name: '손' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('원고가 있으면 아트보드와 툴바를 보여주고, 핀 툴로 시작한다', async ({ page }) => {
  // when
  await page.goto('/projects/demo/canvases/sample')

  // then
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })
  await expect(toolbar.getByRole('button')).toHaveCount(5)
  await expect(toolbar.getByRole('button', { name: '핀', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(toolbar.getByRole('button', { name: '선택' })).toHaveAttribute('aria-pressed', 'false')
  await expect(toolbar.getByRole('button', { name: '그리기', exact: true })).toBeEnabled()
  await expect(toolbar.getByRole('button', { name: '이미지', exact: true })).toBeEnabled()
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
  const artboardVisible = await page.evaluate(() =>
    (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.artboard')?.visible(),
  )
  expect(artboardVisible).toBe(true)
})

test('창을 좁혀도 드롭존은 캔버스 영역 안에서 줄고, 양옆 패널 위로 넘어가지 않는다', async ({ page }) => {
  // given — 캔버스 영역이 드롭존(408px)보다 좁아지는 창
  await page.setViewportSize({ width: 720, height: 700 })
  await page.goto('/projects/demo/canvases/demo')
  const box = page.getByTestId('canvas-dropzone').getByRole('button')
  await expect(box).toBeVisible()

  // then
  const workspace = (await page.getByRole('main').boundingBox())!
  const dropzone = (await box.boundingBox())!
  expect(workspace.width).toBeLessThan(408)
  expect(dropzone.x).toBeGreaterThanOrEqual(workspace.x)
  expect(dropzone.x + dropzone.width).toBeLessThanOrEqual(workspace.x + workspace.width)

  // 패널 자리에서 맨 위에 있는 것은 패널이다
  const covering = await page.evaluate(([leftX, rightX, y]) => {
    const owner = (x: number) => document.elementFromPoint(x, y)?.closest('aside')?.getAttribute('aria-label') ?? null
    return [owner(leftX), owner(rightX)]
  }, [workspace.x - 4, workspace.x + workspace.width + 4, dropzone.y + dropzone.height / 2])
  expect(covering).toEqual(['프로젝트 패널', '핀 패널'])
})

test('툴바 버튼에 호버하면 위쪽에 이름과 단축키 툴팁이 뜬다', async ({ page }) => {
  // given
  await page.goto('/projects/demo/canvases/sample')
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })
  const draw = toolbar.getByRole('button', { name: '그리기' })
  const tooltip = toolbar.getByRole('tooltip').filter({ hasText: '그리기' })
  await expect(tooltip).toBeHidden()

  // when
  await draw.hover()

  // then
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toHaveText('그리기D')
  const tip = (await tooltip.boundingBox())!
  const button = (await draw.boundingBox())!
  expect(tip.y + tip.height).toBeLessThan(button.y)

  // 아직 없는 핀 툴도 이름을 알려 준다
  await toolbar.getByRole('button', { name: '핀' }).hover({ force: true })
  await expect(toolbar.getByRole('tooltip').filter({ hasText: '핀' })).toBeVisible()
})
