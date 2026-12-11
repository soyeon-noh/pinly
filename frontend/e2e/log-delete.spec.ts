import { expect, test, type Page } from '@playwright/test'

const panel = (page: Page) => page.getByRole('region', { name: '피드백 로그' })
const row = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const menu = (page: Page, name: string) => page.getByRole('menu', { name: `${name} 메뉴` })
const anyMenu = (page: Page) => page.getByRole('menu')
const dialog = (page: Page) => page.getByRole('dialog')

async function openMenu(page: Page, name: string) {
  await row(page, name).click({ button: 'right' })
  await expect(menu(page, name)).toBeVisible()
}

test.describe('기본 사용자(찹쌀)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/projects/demo/canvases/sample')
    await expect(row(page, '260722 라운드 2')).toBeVisible()
  })

  test('⋯ 버튼 없이 우클릭한 자리에 메뉴가 뜨고, Esc 로 닫으면 행으로 포커스가 돌아온다', async ({ page }) => {
    // then — 행·카드에 메뉴 버튼이 없다
    await expect(panel(page).getByRole('button', { name: /메뉴$/ })).toHaveCount(0)

    // when
    const box = (await row(page, '260721 라운드 1').boundingBox())!
    await page.mouse.click(box.x + 20, box.y + box.height / 2, { button: 'right' })

    // then — 메뉴 왼쪽 위가 포인터 자리, 메뉴가 열린 행은 강조한다
    const rowMenu = menu(page, '260721 라운드 1')
    await expect(rowMenu).toBeVisible()
    const menuBox = (await rowMenu.boundingBox())!
    expect(Math.abs(menuBox.x - (box.x + 20))).toBeLessThan(2)
    expect(Math.abs(menuBox.y - (box.y + box.height / 2))).toBeLessThan(2)
    await expect(panel(page).locator('li[data-menu-open]')).toContainText('260721 라운드 1')
    await expect(rowMenu.getByRole('menuitem', { name: '이름 바꾸기' })).toBeFocused()

    // when
    await page.keyboard.press('Escape')

    // then
    await expect(anyMenu(page)).toHaveCount(0)
    await expect(row(page, '260721 라운드 1')).toBeFocused()

    // when — 다른 행을 우클릭하면 그 행의 메뉴만 뜬다
    await openMenu(page, '260721 라운드 1')
    await openMenu(page, '260722 라운드 2')

    // then
    await expect(anyMenu(page)).toHaveCount(1)
  })

  test('남이 만든 행·카드는 우클릭해도 메뉴가 뜨지 않는다', async ({ page }) => {
    // when
    await row(page, '260720 라운드 1').click({ button: 'right' })
    await panel(page).getByRole('button', { name: 'Character sheet', exact: true }).click({ button: 'right' })

    // then
    await expect(anyMenu(page)).toHaveCount(0)
  })

  test('보고 있던 피드백을 지우면 확인 후 같은 로그의 최신 피드백으로 옮기고, 뒤로 가도 지운 곳으로 돌아가지 않는다', async ({ page }) => {
    // given
    await page.goto('/projects/demo/canvases/demo')
    await row(page, '260722 라운드 2').click()
    await expect(page).toHaveURL(/canvases\/sample$/)

    // when
    await openMenu(page, '260722 라운드 2')
    await menu(page, '260722 라운드 2').getByRole('menuitem', { name: '피드백 삭제' }).click()

    // then — 확인 모달, 처음 포커스는 취소
    await expect(dialog(page)).toContainText('피드백을 삭제할까요?')
    await expect(dialog(page)).toContainText('‘260722 라운드 2’의 이미지·그림·핀이 모두 삭제되고 되돌릴 수 없어요.')
    await expect(dialog(page).getByRole('button', { name: '취소' })).toBeFocused()

    // when
    await dialog(page).getByRole('button', { name: '삭제' }).click()

    // then
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(/canvases\/sample-round-1$/)
    await expect(row(page, '260722 라운드 2')).toHaveCount(0)
    await expect(row(page, '260721 라운드 1')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('status').filter({ hasText: '‘260722 라운드 2’ 피드백을 삭제했어요' })).toBeVisible()

    // when — 뒤로 가기는 지운 캔버스가 아니라 그 전 주소로 간다
    await page.goBack()

    // then
    await expect(page).toHaveURL(/canvases\/demo$/)

    // when — 새로고침해도 남아 있지 않고, 주소로 직접 가면 찾을 수 없다
    await page.goto('/projects/demo/canvases/sample')

    // then
    await expect(page.getByText('캔버스를 찾을 수 없어요. 주소를 확인해 주세요.')).toBeVisible()
    await expect(row(page, '260722 라운드 2')).toHaveCount(0)
  })

  test('Esc·취소로 닫으면 지우지 않는다', async ({ page }) => {
    // when
    await openMenu(page, '260721 라운드 1')
    await menu(page, '260721 라운드 1').getByRole('menuitem', { name: '피드백 삭제' }).click()
    await page.keyboard.press('Escape')

    // then
    await expect(dialog(page)).toHaveCount(0)
    await expect(row(page, '260721 라운드 1')).toBeVisible()

    // when
    await openMenu(page, '260721 라운드 1')
    await menu(page, '260721 라운드 1').getByRole('menuitem', { name: '피드백 삭제' }).click()
    await dialog(page).getByRole('button', { name: '취소' }).click()

    // then
    await expect(dialog(page)).toHaveCount(0)
    await expect(row(page, '260721 라운드 1')).toBeVisible()
  })

  test('로그의 마지막 피드백은 지울 수 없고 이유를 알려 준다', async ({ page }) => {
    // when
    await openMenu(page, '260916 라운드 1')
    const item = menu(page, '260916 라운드 1').getByRole('menuitem', { name: /피드백 삭제/ })

    // then
    await expect(item).toHaveAttribute('aria-disabled', 'true')
    await expect(item).toContainText('마지막 피드백은 지울 수 없어요 · 로그를 지워 주세요')

    // when — 비활성 항목도 눌러 본다
    await item.click({ force: true })

    // then
    await expect(dialog(page)).toHaveCount(0)
  })

  test('행 메뉴의 이름 바꾸기로 이름 편집을 시작한다', async ({ page }) => {
    // when
    await openMenu(page, '260721 라운드 1')
    await menu(page, '260721 라운드 1').getByRole('menuitem', { name: '이름 바꾸기' }).click()

    // then
    await expect(panel(page).getByRole('textbox', { name: '피드백 이름' })).toBeFocused()
  })

  test('카드 이름을 우클릭해 로그를 지우면 안의 피드백과 캔버스가 함께 사라지고 다른 로그로 옮긴다', async ({ page }) => {
    // when
    await panel(page).getByRole('button', { name: 'Scene 3 background', exact: true }).click({ button: 'right' })

    // then
    const cardMenu = menu(page, 'Scene 3 background')
    await expect(cardMenu).toBeVisible()

    // when
    await cardMenu.getByRole('menuitem', { name: '로그 삭제' }).click()

    // then
    await expect(dialog(page)).toContainText('‘Scene 3 background’와 안의 피드백 2개')

    // when
    await dialog(page).getByRole('button', { name: '삭제' }).click()

    // then — 가장 최근 로그의 최신 피드백
    await expect(page).toHaveURL(/canvases\/demo$/)
    await expect(panel(page).getByRole('button', { name: 'Scene 3 background 열기' })).toHaveCount(0)
    await expect(row(page, '260721 라운드 1')).toHaveCount(0)

    // when
    await page.goto('/projects/demo/canvases/sample-round-1')

    // then
    await expect(page.getByText('캔버스를 찾을 수 없어요. 주소를 확인해 주세요.')).toBeVisible()
  })

  test('프로젝트의 마지막 로그는 지울 수 없다', async ({ page }) => {
    // given
    await page.goto('/projects/second/canvases/second-log-1')
    await expect(row(page, '260916 라운드 1')).toBeVisible()

    // when
    await panel(page).getByRole('button', { name: '피드백 로그 1', exact: true }).click({ button: 'right' })

    // then
    const item = menu(page, '피드백 로그 1').getByRole('menuitem', { name: /로그 삭제/ })
    await expect(item).toHaveAttribute('aria-disabled', 'true')
    await expect(item).toContainText('마지막 로그는 지울 수 없어요')
  })
})

test('남이 더한 피드백이 든 로그는 카드 주인이 지울 수 없고 프로젝트 마스터만 지운다', async ({ page }) => {
  // given — 프로젝트 마스터(호떡)가 찹쌀의 카드에 피드백을 더한다
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('pinly:e2e:user-set')) {
      localStorage.setItem('pinly:mock:current-user', 'mock-owner')
      sessionStorage.setItem('pinly:e2e:user-set', '1')
    }
  })
  await page.goto('/projects/demo/canvases/demo')
  await panel(page).getByRole('button', { name: 'Scene 3 background에 새 피드백 추가' }).click({ force: true })
  await expect(panel(page).getByRole('textbox', { name: '피드백 이름' })).toBeFocused()
  await page.keyboard.press('Escape')

  // when — 찹쌀로 본다
  await page.evaluate(() => localStorage.setItem('pinly:mock:current-user', 'mock-user'))
  await page.reload()
  await panel(page).getByRole('button', { name: 'Scene 3 background', exact: true }).click({ button: 'right' })

  // then
  const item = menu(page, 'Scene 3 background').getByRole('menuitem', { name: /로그 삭제/ })
  await expect(item).toHaveAttribute('aria-disabled', 'true')
  await expect(item).toContainText('다른 사람이 만든 피드백이 있어 프로젝트 마스터만 지울 수 있어요')

  // when — 다시 호떡으로 본다
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.setItem('pinly:mock:current-user', 'mock-owner'))
  await page.reload()
  await panel(page).getByRole('button', { name: 'Scene 3 background', exact: true }).click({ button: 'right' })

  // then
  await expect(menu(page, 'Scene 3 background').getByRole('menuitem', { name: '로그 삭제' })).not.toHaveAttribute(
    'aria-disabled',
  )
})
