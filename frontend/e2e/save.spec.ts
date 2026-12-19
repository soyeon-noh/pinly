import { expect, test, type Page } from '@playwright/test'

interface PinlyDebugWindow {
  __pinly?: { doc(): { elements: { type: string }[] } | null; stage(): unknown }
}

const SAMPLE_URL = '/projects/demo/canvases/sample'

const drawingCount = (page: Page) =>
  page.evaluate(
    () => (window as PinlyDebugWindow).__pinly!.doc()!.elements.filter((element) => element.type === 'drawing').length,
  )

const saveStatus = (page: Page) => page.getByTestId('save-status')

/** 저장됨·저장 중은 화면에 보이지 않고 data-status 로만 남는다 */
const expectSaveStatus = (page: Page, status: 'saved' | 'pending') =>
  expect(saveStatus(page)).toHaveAttribute('data-status', status)

async function ready(page: Page) {
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
}

async function drawLine(page: Page, offset = 0) {
  await page.keyboard.press('d')
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const y = box.y + box.height * 0.4 + offset
  await page.mouse.move(box.x + box.width * 0.3, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, y + 30, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto(SAMPLE_URL)
  await ready(page)
})

test('선을 그리면 잠시 뒤 저장되고 새로고침해도 복원된다 (Phase 3 완료 기준)', async ({ page }) => {
  // given
  await expectSaveStatus(page, 'saved')

  // when
  await drawLine(page)

  // then — 자동저장은 조용히 끝난다. 저장 표시는 화면에 나오지 않는다
  await expectSaveStatus(page, 'pending')
  await expect(saveStatus(page)).toBeHidden()
  await expectSaveStatus(page, 'saved')
  await expect(saveStatus(page)).toBeHidden()
  await expect(page.getByText(/저장됨|저장 중/)).toHaveCount(0)

  // when
  await page.reload()
  await ready(page)

  // then
  expect(await drawingCount(page)).toBe(1)
})

test('그리자마자 새로고침해도 탭을 떠날 때 저장해 사라지지 않는다', async ({ page }) => {
  // when
  await drawLine(page)
  await page.reload()
  await ready(page)

  // then
  expect(await drawingCount(page)).toBe(1)
})

test('그리자마자 행을 바꿨다 돌아와도 선이 남아 있다', async ({ page }) => {
  // given
  const panel = page.getByRole('region', { name: '피드백 로그' })

  // when
  await drawLine(page)
  await panel.getByRole('button', { name: '260721 라운드 1', exact: true }).click()
  await expect(page).toHaveURL(/sample-round-1$/)
  await ready(page)

  // then — 다른 행에는 없다
  await expect.poll(() => drawingCount(page)).toBe(0)

  // when
  await panel.getByRole('button', { name: '260722 라운드 2', exact: true }).click()
  await expect(page).toHaveURL(/sample$/)

  // then
  await expect.poll(() => drawingCount(page)).toBe(1)
})

test('⌘/Ctrl+Z 로 한 획씩 되돌리고 ⇧ 를 더해 다시 하며, 그 결과가 저장된다', async ({ page }) => {
  // given
  await drawLine(page)
  await drawLine(page, 40)
  expect(await drawingCount(page)).toBe(2)

  // when / then
  await page.keyboard.press('Control+KeyZ')
  expect(await drawingCount(page)).toBe(1)
  await page.keyboard.press('Control+KeyZ')
  expect(await drawingCount(page)).toBe(0)
  await page.keyboard.press('Control+Shift+KeyZ')
  expect(await drawingCount(page)).toBe(1)

  // when
  await page.reload()
  await ready(page)

  // then
  expect(await drawingCount(page)).toBe(1)
})

test('저장 후 뷰포트와 되돌리기 기록이 초기화되지 않는다', async ({ page }) => {
  // given
  await drawLine(page)
  await expectSaveStatus(page, 'saved')

  // when
  await page.keyboard.press('Control+KeyZ')

  // then
  expect(await drawingCount(page)).toBe(0)
})

test('저장에 실패하면 알려 주고 Retry 로 다시 저장한다', async ({ page }) => {
  // given — localStorage 쓰기를 막는다
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Object.assign(window, { restoreStorage: () => (Storage.prototype.setItem = original) })
    Storage.prototype.setItem = () => {
      throw new Error('저장 실패')
    }
  })

  // when
  await drawLine(page)

  // then
  await expect(page.getByRole('alert')).toContainText('저장하지 못했어요')

  // when
  await page.evaluate(() => (window as unknown as { restoreStorage(): void }).restoreStorage())
  await page.getByRole('button', { name: '다시 시도' }).click()

  // then — 저장되면 배너가 사라진다
  await expectSaveStatus(page, 'saved')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await ready(page)
  expect(await drawingCount(page)).toBe(1)
})

test('다른 탭이 먼저 저장하면 덮어쓰지 않고 안내하며, Reload 로 최신 문서를 연다', async ({ page, context }) => {
  // given — 같은 캔버스를 연 두 번째 탭
  const other = await context.newPage()
  await other.goto(SAMPLE_URL)
  await ready(other)

  // when — 두 번째 탭이 먼저 저장하고, 첫 탭은 옛 기준으로 저장한다
  await drawLine(other)
  await expectSaveStatus(other, 'saved')
  await page.bringToFront()
  await drawLine(page)
  await drawLine(page, 40)

  // then
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('먼저 저장했어요')

  // when
  await alert.getByRole('button', { name: '새로고침' }).click()
  await ready(page)

  // then — 두 번째 탭의 선 하나만 남아 있다
  expect(await drawingCount(page)).toBe(1)
})

test('모르는 스키마 버전은 읽기 전용으로 열리고 그리기 툴이 없다. 핀은 문서 밖이라 남길 수 있다', async ({ page }) => {
  // given
  await page.evaluate(() => {
    const canvas = {
      id: 'future',
      projectId: 'demo',
      name: 'future',
      updatedAt: '2026-01-01T00:00:00.000Z',
      document: {
        schemaVersion: 99,
        stage: { width: 1920, height: 1080, background: '#FFFFFF' },
        elements: [{ type: 'image', id: 'i' }],
      },
    }
    localStorage.setItem('pinly:mock:canvases', JSON.stringify({ future: canvas }))
  })

  // when
  await page.goto('/projects/demo/canvases/future')

  // then
  await expect(page.getByRole('status').filter({ hasText: '보기만 할 수 있어요' })).toBeVisible()
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })
  await expect(toolbar.getByRole('button', { name: '그리기' })).toBeDisabled()
  await expect(toolbar.getByRole('button', { name: '핀', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // when
  await page.keyboard.press('d')

  // then
  await expect(page.getByRole('group', { name: '펜 설정' })).toHaveCount(0)
})
