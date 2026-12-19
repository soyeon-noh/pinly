import { expect, test, type Page } from '@playwright/test'

/** src/features/canvas/debug/installDebugHook.ts 가 붙이는 개발용 API 중 여기서 쓰는 부분 */
interface PinlyDebugWindow {
  __pinly?: { stage(): unknown; viewport(): { x: number; y: number; scale: number } }
}

const SHOT_DIR = process.env.PIN_SHOT_DIR
const shot = async (page: Page, name: string) => {
  if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/${name}.png` })
}

const pinPanel = (page: Page) => page.getByRole('complementary', { name: '핀 패널' })
const toolbar = (page: Page) => page.getByRole('toolbar', { name: '캔버스 툴' })
const pinMarker = (page: Page, number: number) => page.getByRole('main').getByRole('button', { name: new RegExp(`^핀 #${number}( |$)`) })
const thread = (page: Page, number: number) => page.getByRole('region', { name: `핀 #${number}` })

async function ready(page: Page) {
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
}

/** stage 좌표 → 페이지 좌표 */
async function toPage(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const viewport = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport())
  return { x: box.x + viewport.x + x * viewport.scale, y: box.y + viewport.y + y * viewport.scale }
}

const asUser = (page: Page, userId: string) =>
  page.addInitScript((id) => localStorage.setItem('pinly:mock:current-user', id), userId)

test.describe('최신 라운드 (sample, 기본 사용자 찹쌀)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/projects/demo/canvases/sample')
    await ready(page)
    await expect(pinMarker(page, 1)).toBeVisible()
  })

  test('핀 툴로 시작하고, 시드 핀 두 개가 안 읽음으로 패널에 최신순으로 보인다', async ({ page }) => {
    // then
    await expect(toolbar(page).getByRole('button', { name: '핀', exact: true })).toHaveAttribute('aria-pressed', 'true')
    const items = pinPanel(page).getByRole('listitem')
    await expect(items).toHaveCount(2)
    await expect(items.nth(0)).toContainText('#2 · 260722 라운드 2')
    await expect(items.nth(1)).toContainText('#1 · 260722 라운드 2')
    await expect(pinMarker(page, 1)).toHaveAccessibleName(/안 읽음/)
    await shot(page, '01-initial')
  })

  test('캔버스를 눌러 핀을 남기면 3번이 되고 스레드가 열린다. 답글을 달 수 있다', async ({ page }) => {
    // when
    const point = await toPage(page, 300, 700)
    await page.mouse.click(point.x, point.y)
    const input = page.getByRole('textbox', { name: '핀 내용' })
    await expect(input).toBeFocused()
    await input.fill('여기 선이 끊겨요')
    await shot(page, '02-draft')
    await input.press('Enter')

    // then
    await expect(thread(page, 3)).toBeVisible()
    await expect(thread(page, 3)).toContainText('여기 선이 끊겨요')
    await expect(pinPanel(page).getByRole('listitem').first()).toContainText('#3')

    // when
    const reply = thread(page, 3).getByRole('textbox', { name: '답글' })
    await reply.fill('확인했어요')
    await reply.press('Enter')

    // then
    await expect(thread(page, 3)).toContainText('확인했어요')
    await expect(pinPanel(page).getByRole('listitem').first()).toContainText('답글 1개')
    await shot(page, '03-thread')

    // when — 새로 고쳐도 남아 있다
    await page.reload()
    await ready(page)

    // then
    await expect(pinMarker(page, 3)).toBeVisible()
  })

  test('새 핀 입력창의 핀과 만들어진 핀이 같은 자리에 있고, 둘 다 끝이 누른 자리를 가리킨다', async ({ page }) => {
    // given
    const point = await toPage(page, 300, 700)
    await page.mouse.click(point.x, point.y)
    const input = page.getByRole('textbox', { name: '핀 내용' })
    await input.fill('위치 확인')
    const draftShape = (await page.locator('[data-pin-ui] [data-state="draft"] svg').boundingBox())!

    // when
    await input.press('Enter')
    await expect(thread(page, 3)).toBeVisible()
    await page.mouse.move(point.x - 200, point.y - 200) // 호버 확대를 피한다
    const pinShape = (await pinMarker(page, 3).locator('svg').boundingBox())!

    // then — 모양의 아래 끝(뾰족한 곳)이 누른 자리다. 호버 확대도 끝을 기준으로 하므로 끝 좌표로 비교한다
    const tip = (box: { x: number; y: number; width: number; height: number }) => ({ x: box.x + box.width / 2, y: box.y + box.height })
    for (const shape of [draftShape, pinShape]) {
      expect(tip(shape).x).toBeCloseTo(point.x, 0)
      expect(tip(shape).y).toBeCloseTo(point.y, 0)
    }
  })

  test('핀을 누르면 스레드가 열리고 읽음이 된다. ⋯ 메뉴로 다시 안 읽음으로 돌린다', async ({ page }) => {
    // when
    await pinMarker(page, 1).click()

    // then
    await expect(thread(page, 1)).toContainText('이거 이렇게 바꿔주세요')
    await expect(pinMarker(page, 1)).not.toHaveAccessibleName(/안 읽음/)

    // when — 닫으면 읽은 핀(흰색)으로 보인다
    await thread(page, 1).getByRole('button', { name: '닫기' }).click()
    await expect(thread(page, 1)).toHaveCount(0)
    await shot(page, '04-read')
    await pinPanel(page).getByRole('listitem').nth(1).hover()
    await pinPanel(page).getByRole('button', { name: '핀 #1 메뉴' }).click()

    // then — 기본 사용자는 남이 만든 핀을 지울 수 없다
    const menu = page.getByRole('menu', { name: '핀 메뉴' })
    await expect(menu.getByRole('menuitem')).toHaveText(['안 읽음으로 표시'])

    // when
    await menu.getByRole('menuitem', { name: '안 읽음으로 표시' }).click()

    // then
    await expect(pinMarker(page, 1)).toHaveAccessibleName(/안 읽음/)
  })

  test('패널 항목을 누르면 캔버스가 핀으로 옮겨 가고 스레드가 열린다', async ({ page }) => {
    // given
    const before = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport())

    // when
    await pinPanel(page).getByRole('button', { name: /^핀 #2 ·/ }).click()

    // then
    await expect(thread(page, 2)).toBeVisible()
    const after = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport())
    expect(after).not.toEqual(before)
    await expect(pinPanel(page).getByRole('listitem').first()).toHaveAttribute('data-selected')
  })

  test('해결하면 초록 핀이 되고 미해결 필터에서 빠진다. 검색은 내용으로 거른다', async ({ page }) => {
    // when
    await pinPanel(page).getByRole('button', { name: '핀 #2 해결로 표시' }).click()

    // then
    await expect(pinMarker(page, 2)).toHaveAccessibleName(/해결됨/)

    // when
    await pinPanel(page).getByRole('button', { name: '핀 필터' }).click()
    await page.getByRole('menu', { name: '필터' }).getByRole('menuitemradio', { name: '미해결' }).click()

    // then
    await expect(pinPanel(page).getByRole('button', { name: '미해결 필터 해제' })).toBeVisible()
    await expect(pinPanel(page).getByRole('listitem')).toHaveCount(1)
    await shot(page, '05-filter')

    // when
    await pinPanel(page).getByRole('button', { name: '미해결 필터 해제' }).click()
    await pinPanel(page).getByRole('searchbox', { name: '핀 검색' }).fill('채색')

    // then
    await expect(pinPanel(page)).toContainText('‘채색’ 검색 결과가 없어요')

    // when
    await pinPanel(page).getByRole('searchbox', { name: '핀 검색' }).fill('감사')

    // then
    await expect(pinPanel(page).getByRole('listitem')).toHaveCount(1)
  })

  test('⇧C 로 핀을 숨기면 토스트가 뜨고, 보이기로 되돌린다. 우클릭 메뉴로도 숨긴다', async ({ page }) => {
    // when
    await page.keyboard.press('Shift+C')

    // then
    await expect(pinMarker(page, 1)).toHaveCount(0)
    await expect(page.getByText('핀을 숨겼어요')).toBeVisible()
    await expect(pinPanel(page).getByRole('listitem')).toHaveCount(2)
    await shot(page, '06-hidden')

    // when
    await page.getByRole('button', { name: '보이기' }).click()

    // then
    await expect(pinMarker(page, 1)).toBeVisible()

    // when
    const point = await toPage(page, 100, 100)
    await page.mouse.click(point.x, point.y, { button: 'right' })
    const menu = page.getByRole('menu', { name: '캔버스 메뉴' })

    // then
    await expect(menu.getByRole('menuitem')).toHaveText(['붙여넣기⌘V', '실행 취소⌘Z', '다시 실행⇧⌘Z', '핀 숨기기⇧C'])
    await shot(page, '07-context-menu')

    // when
    await menu.getByRole('menuitem', { name: /핀 숨기기/ }).click()

    // then
    await expect(pinMarker(page, 1)).toHaveCount(0)
  })

  test('남이 만든 핀은 끌어도 옮겨지지 않는다', async ({ page }) => {
    // given
    const box = (await pinMarker(page, 1).boundingBox())!

    // when
    await page.mouse.move(box.x + 20, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(box.x + 120, box.y + 80, { steps: 5 })
    await page.mouse.up()

    // then
    const after = (await pinMarker(page, 1).boundingBox())!
    expect(after.x).toBeCloseTo(box.x, 0)
  })
})

test.describe('프로젝트 마스터(호떡)', () => {
  test.beforeEach(async ({ page }) => {
    await asUser(page, 'mock-owner')
    await page.goto('/projects/demo/canvases/sample')
    await ready(page)
    await expect(pinMarker(page, 1)).toBeVisible()
  })

  test('자기 핀을 끌어 옮기고, 스레드를 지운다. 지운 번호는 다시 쓰지 않는다', async ({ page }) => {
    // given
    const box = (await pinMarker(page, 1).boundingBox())!

    // when
    await page.mouse.move(box.x + 20, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(box.x + 120, box.y + 80, { steps: 5 })
    await page.mouse.up()

    // then — 옮기기만 하고 스레드는 열리지 않는다
    await expect(thread(page, 1)).toHaveCount(0)
    const moved = (await pinMarker(page, 1).boundingBox())!
    expect(moved.x - box.x).toBeCloseTo(100, -1)
    await page.reload()
    await ready(page)
    expect((await pinMarker(page, 1).boundingBox())!.x - box.x).toBeCloseTo(100, -1)

    // when
    await pinMarker(page, 2).click()
    await thread(page, 2).getByRole('button', { name: '핀 메뉴' }).click()
    await page.getByRole('menu', { name: '핀 메뉴' }).getByRole('menuitem', { name: '스레드 삭제' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('스레드를 삭제할까요?')
    await shot(page, '08-delete-confirm')
    await dialog.getByRole('button', { name: '삭제' }).click()

    // then
    await expect(pinMarker(page, 2)).toHaveCount(0)
    await expect(pinPanel(page).getByRole('listitem')).toHaveCount(1)

    // when — 새 핀은 3번이다
    await page.keyboard.press('p')
    const point = await toPage(page, 300, 700)
    await page.mouse.click(point.x, point.y)
    await page.getByRole('textbox', { name: '핀 내용' }).fill('새 핀')
    await page.getByRole('textbox', { name: '핀 내용' }).press('Enter')

    // then
    await expect(thread(page, 3)).toBeVisible()
  })
})

test('핀이 없는 캔버스에서도 검색창·필터를 누르면 반응한다. 검색어를 쳐도 툴 단축키가 먹지 않는다', async ({ page }) => {
  // given — 핀이 하나도 없는 데모 캔버스
  await page.goto('/projects/demo/canvases/demo')
  await expect(pinPanel(page)).toContainText('아직 핀이 없어요')
  const search = pinPanel(page).getByRole('searchbox', { name: '핀 검색' })
  const pressedTool = () => toolbar(page).locator('button[aria-pressed="true"]').getAttribute('aria-label')
  const toolBefore = await pressedTool()

  // when
  await search.click()
  await page.keyboard.type('vdh')

  // then — 입력창이 포커스를 받아 글자가 들어가고, 단축키(선택·그리기·손)로 툴이 바뀌지 않는다
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('vdh')
  expect(await pressedTool()).toBe(toolBefore)
  await expect(pinPanel(page)).toContainText('아직 핀이 없어요')

  // when — Esc 로 검색어를 지우고, 필터를 연다
  await page.keyboard.press('Escape')
  await expect(search).toHaveValue('')
  await pinPanel(page).getByRole('button', { name: '핀 필터' }).click()

  // then
  await expect(page.getByRole('menu', { name: '필터' })).toBeVisible()
})

test('이전 라운드는 보기만 한다 — 안내 띠, 회색 핀, 핀·그리기·이미지 툴 비활성, 스레드에 입력창 없음', async ({ page }) => {
  // when
  await page.goto('/projects/demo/canvases/sample-round-1')
  await ready(page)

  // then
  await expect(pinPanel(page)).toContainText('이전 라운드예요 · 보기만 가능해요')
  for (const name of ['핀', '그리기', '이미지']) {
    await expect(toolbar(page).getByRole('button', { name, exact: true })).toBeDisabled()
  }
  await expect(toolbar(page).getByRole('button', { name: '선택', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status').filter({ hasText: '프로젝트 마스터만' })).toHaveCount(0)
  await expect(pinPanel(page).getByRole('button', { name: '핀 #1 메뉴' })).toHaveCount(0)

  // when
  await pinMarker(page, 1).click()

  // then
  await expect(thread(page, 1)).toContainText('네, 확인했습니다')
  await expect(thread(page, 1).getByRole('textbox')).toHaveCount(0)
  await expect(thread(page, 1).getByRole('button', { name: '핀 메뉴' })).toHaveCount(0)
  await shot(page, '09-previous-round')
})
