import { expect, test, type Page } from '@playwright/test'

const panel = (page: Page) => page.getByRole('region', { name: '피드백 로그' })
const row = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })

/** 새 라운드 이름의 날짜 접두어 (yyMMdd) */
const today = () => {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(now.getFullYear() % 100)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
}

test.beforeEach(async ({ page }) => {
  await page.goto('/projects/demo/canvases/demo')
  await expect(row(page, '260916 라운드 1')).toBeVisible()
})

test('행을 누르면 그 캔버스로 바뀌고 현재 행이 표시된다', async ({ page }) => {
  // then — 시작은 빈 캔버스
  await expect(row(page, '260916 라운드 1')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()

  // when
  await row(page, '260722 라운드 2').click()

  // then
  await expect(page).toHaveURL(/\/projects\/demo\/canvases\/sample$/)
  await expect(row(page, '260722 라운드 2')).toHaveAttribute('aria-current', 'page')
  await expect(row(page, '260916 라운드 1')).not.toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  await expect(page.getByRole('toolbar', { name: '캔버스 툴' })).toBeVisible()
})

test('카드를 접으면 행이 숨고 다시 펴면 보인다', async ({ page }) => {
  // when
  await panel(page).getByRole('button', { name: 'Scene 3 background 접기' }).click()

  // then
  await expect(row(page, '260722 라운드 2')).toHaveCount(0)

  // when
  await panel(page).getByRole('button', { name: 'Scene 3 background 펼치기' }).click()

  // then
  await expect(row(page, '260722 라운드 2')).toBeVisible()
})

test('상태 칩으로 상태를 지정·해제하고 새로고침해도 남는다', async ({ page }) => {
  // given
  const chip = panel(page).getByRole('listitem').filter({ hasText: '260916 라운드 1' }).last().getByRole('button', { name: '상태 추가' })

  // when
  await chip.click()
  const menu = page.getByRole('menu', { name: '상태 변경하기' })
  await expect(menu.getByRole('menuitemradio')).toHaveText(['검토 대기', '수정 대기', '컨펌 완료'])
  await expect(menu.getByRole('menuitem', { name: '상태 지우기' })).toHaveCount(0)
  await menu.getByRole('menuitemradio', { name: '수정 대기' }).click()

  // then
  await expect(menu).toHaveCount(0)
  await page.reload()
  const changed = panel(page).getByRole('button', { name: '수정 대기' })
  await expect(changed).toBeVisible()

  // when
  await changed.click()
  await expect(page.getByRole('menuitemradio', { name: '수정 대기' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('menuitem', { name: '상태 지우기' }).click()

  // then
  await expect(panel(page).getByRole('button', { name: '수정 대기' })).toHaveCount(0)
})

test('상태 메뉴는 시안처럼 왼쪽 패널 바로 바깥, 그 행 높이에 뜬다 (Figma 566:1755)', async ({ page }) => {
  // given
  const projectPanel = page.getByRole('complementary', { name: '프로젝트 패널' })
  const targetRow = panel(page).getByRole('listitem').filter({ hasText: '260722 라운드 2' }).last()

  // when
  await targetRow.getByRole('button', { name: '검토 대기' }).click()

  // then — 패널 오른쪽 끝 + 6px, 행 위쪽 + 1px
  const menu = page.getByRole('menu', { name: '상태 변경하기' })
  await expect(menu).toBeVisible()
  const panelBox = (await projectPanel.boundingBox())!
  const rowBox = (await targetRow.boundingBox())!
  const menuBox = (await menu.boundingBox())!
  expect(menuBox.x).toBeCloseTo(panelBox.x + panelBox.width + 6, 0)
  expect(menuBox.y).toBeCloseTo(rowBox.y + 1, 0)
})

test('상태 메뉴는 Esc 와 바깥 클릭으로 닫힌다', async ({ page }) => {
  // given
  const chip = panel(page).getByRole('button', { name: '컨펌 완료' })
  const menu = page.getByRole('menu', { name: '상태 변경하기' })

  // when / then
  await chip.click()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(chip).toBeFocused()

  await chip.click()
  await page.getByTestId('canvas-dropzone').click()
  await expect(menu).toHaveCount(0)
})

test('+ 로 행을 만들면 "날짜 라운드 N" 이름으로 빈 캔버스로 이동하고 바로 이름을 고칠 수 있다', async ({ page }) => {
  // when
  await panel(page).getByRole('button', { name: 'Scene 3 background에 새 피드백 추가' }).click({ force: true })

  // then
  const input = panel(page).getByRole('textbox', { name: '피드백 이름' })
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(`${today()} 라운드 3`)
  await expect(page).not.toHaveURL(/canvases\/(demo|sample)$/)
  // 수정본을 새로 올리도록 빈 캔버스로 시작한다
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()

  // when
  await input.fill('260801 라운드 3')
  await input.press('Enter')

  // then
  await expect(row(page, '260801 라운드 3')).toHaveAttribute('aria-current', 'page')
  const names = await panel(page).getByRole('listitem').filter({ hasText: 'Scene 3 background' }).getByRole('button', { name: /라운드 \d+$/ }).allTextContents()
  expect(names).toEqual(['260801 라운드 3', '260722 라운드 2', '260721 라운드 1'])
})

test('+ 로 카드를 만들면 "피드백 로그 N" 과 "날짜 라운드 1" 이 생기고 새 캔버스로 이동한다', async ({ page }) => {
  // when — 이미 "피드백 로그 1" 이 있다
  await panel(page).getByRole('button', { name: '로그 추가', exact: true }).click()

  // then
  const input = panel(page).getByRole('textbox', { name: '로그 이름' })
  await expect(input).toHaveValue('피드백 로그 2')
  await input.press('Escape')
  await expect(panel(page).getByRole('button', { name: '피드백 로그 2', exact: true })).toBeVisible()
  await expect(row(page, `${today()} 라운드 1`)).toHaveAttribute('aria-current', 'page')
  await expect(page).not.toHaveURL(/canvases\/demo$/)
})

test('더블클릭으로 이름을 고치고 Esc 로 취소할 수 있다', async ({ page }) => {
  // when
  await panel(page).getByRole('button', { name: 'Scene 3 background', exact: true }).dblclick()
  const input = panel(page).getByRole('textbox', { name: '로그 이름' })
  await input.fill('취소될 이름')
  await input.press('Escape')

  // then
  await expect(panel(page).getByRole('button', { name: 'Scene 3 background', exact: true })).toBeVisible()

  // when
  await panel(page).getByRole('button', { name: 'Scene 3 background', exact: true }).dblclick()
  await input.fill('장면 3')
  await input.press('Enter')

  // then
  await page.reload()
  await expect(panel(page).getByRole('button', { name: '장면 3', exact: true })).toBeVisible()
})

test('로그 검색은 이름으로 거르고 Esc 로 닫힌다', async ({ page }) => {
  // when
  await panel(page).getByRole('button', { name: '로그 검색' }).click()
  const search = panel(page).getByRole('searchbox', { name: '로그 이름으로 검색' })
  await search.fill('라운드 2')

  // then
  await expect(row(page, '260722 라운드 2')).toBeVisible()
  await expect(row(page, '260721 라운드 1')).toHaveCount(0)
  await expect(row(page, '260916 라운드 1')).toHaveCount(0)

  // when
  await search.fill('없는 이름')

  // then
  await expect(panel(page).getByText('검색 결과가 없어요.')).toBeVisible()

  // when
  await search.press('Escape')

  // then
  await expect(search).toHaveCount(0)
  await expect(row(page, '260916 라운드 1')).toBeVisible()
})

test('이름을 입력하는 중에는 캔버스 단축키가 동작하지 않는다', async ({ page }) => {
  // given
  await row(page, '260722 라운드 2').click()
  await panel(page).getByRole('button', { name: '로그 검색' }).click()

  // when
  await panel(page).getByRole('searchbox').press('d')

  // then
  await expect(page.getByRole('group', { name: '펜 설정' })).toHaveCount(0)
})

test('왼쪽 패널을 접으면 48px 이 되고 캔버스가 넓어지며, 펴면 상태가 남아 있다', async ({ page }) => {
  // given
  await panel(page).getByRole('button', { name: 'Scene 3 background 접기' }).click()
  const stageWidth = (await page.getByTestId('canvas-stage').boundingBox())!.width

  // when
  await page.getByRole('button', { name: '패널 접기' }).click()

  // then
  await expect(panel(page)).toBeHidden()
  await expect(page.getByRole('complementary', { name: '프로젝트 패널' })).toHaveCSS('width', '48px')
  await expect.poll(async () => (await page.getByTestId('canvas-stage').boundingBox())!.width).toBe(stageWidth + 192)

  // when
  await page.getByRole('button', { name: '패널 펼치기' }).click()

  // then
  await expect(panel(page).getByRole('button', { name: 'Scene 3 background 펼치기' })).toBeVisible()
})

test('공유는 현재 주소를 복사하고 툴바 위 토스트로 알린 뒤 5초 안에 사라진다', async ({ page, context }) => {
  // given
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const share = page.getByRole('button', { name: '공유' })

  // when
  await share.click()

  // then
  const toast = page.getByRole('status').filter({ hasText: '링크를 복사했어요' })
  await expect(toast).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
  await expect(toast).toHaveCount(0, { timeout: 7000 })
})

test('로고는 홈으로 가는 링크이고, 프로젝트 전환 드롭다운은 없다', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'pinly 홈' })).toHaveAttribute('href', '/')
  await expect(page.getByRole('heading', { name: '괜멋꿈' })).toBeVisible()
  await expect(page.getByRole('button', { name: '프로젝트 전환' })).toHaveCount(0)
})
