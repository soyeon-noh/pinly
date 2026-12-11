import { expect, test, type Page } from '@playwright/test'

interface PinlyDebugWindow {
  __pinly?: { stage(): unknown }
}

const panel = (page: Page) => page.getByRole('region', { name: '피드백 로그' })
const toolbar = (page: Page) => page.getByRole('toolbar', { name: '캔버스 툴' })
const notice = (page: Page) => page.getByRole('status').filter({ hasText: '프로젝트 마스터만 고칠 수 있어요' })

async function openRow(page: Page, name: string) {
  await panel(page).getByRole('button', { name, exact: true }).click()
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
}

test.describe('기본 사용자(찹쌀) — 프로젝트 마스터가 아니다', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/projects/demo/canvases/demo')
    await expect(panel(page).getByRole('button', { name: '260720 라운드 1', exact: true })).toBeVisible()
  })

  test('남이 만든 카드에는 행을 더할 수 없고, 이름도 고칠 수 없다', async ({ page }) => {
    // then
    await expect(panel(page).getByRole('button', { name: 'Character sheet에 새 피드백 추가' })).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: 'Scene 3 background에 새 피드백 추가' })).toHaveCount(1)

    // when
    await panel(page).getByRole('button', { name: 'Character sheet', exact: true }).dblclick()
    await panel(page).getByRole('button', { name: '260720 라운드 1', exact: true }).dblclick()

    // then
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
  })

  test('남이 만든 로그의 캔버스는 읽기 전용이고 누가 만들었는지 알려 준다', async ({ page }) => {
    // when
    await openRow(page, '260720 라운드 1')

    // then
    await expect(notice(page)).toContainText('호떡님이 만든')
    await expect(toolbar(page).getByRole('button', { name: '그리기' })).toBeDisabled()
    await expect(toolbar(page).getByRole('button', { name: '이미지' })).toBeDisabled()
    await expect(toolbar(page).getByRole('button', { name: '선택' })).toBeEnabled()

    // when
    await page.keyboard.press('d')

    // then
    await expect(page.getByRole('group', { name: '펜 설정' })).toHaveCount(0)
  })

  test('남이 만든 로그도 상태는 바꿀 수 있다', async ({ page }) => {
    // given
    const row = panel(page).getByRole('listitem').filter({ hasText: '260720 라운드 1' }).last()

    // when
    await row.getByRole('button', { name: '상태 추가' }).click()
    await page.getByRole('menuitemradio', { name: '컨펌 완료' }).click()

    // then
    await expect(row.getByRole('button', { name: '컨펌 완료' })).toBeVisible()
  })

  test('내가 만든 로그는 고칠 수 있고 안내가 없다', async ({ page }) => {
    // when
    await openRow(page, '260722 라운드 2')

    // then
    await expect(toolbar(page).getByRole('button', { name: '그리기' })).toBeEnabled()
    await expect(notice(page)).toHaveCount(0)
  })
})

test.describe('프로젝트 마스터(호떡)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pinly:mock:current-user', 'mock-owner'))
    await page.goto('/projects/demo/canvases/demo')
    await expect(panel(page).getByRole('button', { name: '260916 라운드 1', exact: true })).toBeVisible()
  })

  test('남이 만든 로그도 이름을 고치고 행을 더하며 캔버스를 고칠 수 있다', async ({ page }) => {
    // then — 찹쌀이 만든 카드
    await expect(panel(page).getByRole('button', { name: 'Scene 3 background에 새 피드백 추가' })).toHaveCount(1)
    await expect(page.getByTestId('canvas-dropzone')).toBeVisible() // demo 는 빈 캔버스

    // when
    await panel(page).getByRole('button', { name: '260916 라운드 1', exact: true }).dblclick()

    // then
    await expect(panel(page).getByRole('textbox', { name: '피드백 이름' })).toBeFocused()
    await page.keyboard.press('Escape')

    // when
    await openRow(page, '260722 라운드 2')

    // then
    await expect(toolbar(page).getByRole('button', { name: '그리기' })).toBeEnabled()
    await expect(notice(page)).toHaveCount(0)
  })
})
