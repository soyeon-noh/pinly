import { expect, test, type Page } from '@playwright/test'

interface Element {
  id: string
  type: string
  x: number
  y: number
  width?: number
  height?: number
  s3Key?: string
}
interface PinlyDebugWindow {
  __pinly?: {
    doc(): { stage: { width: number; height: number }; elements: Element[] } | null
    viewport(): { x: number; y: number; scale: number } | null
    stage(): {
      find(selector: string): { image(): HTMLImageElement | undefined; nodes(): { id(): string }[] }[]
    } | null
  }
}

const DEMO_URL = '/projects/demo/canvases/demo'

const doc = (page: Page) => page.evaluate(() => (window as PinlyDebugWindow).__pinly!.doc()!)
const images = async (page: Page) => (await doc(page)).elements.filter((element) => element.type === 'image')

/** Konva 가 실제로 불러온 이미지들의 원본 폭 */
const renderedImageWidths = (page: Page) =>
  page.evaluate(() =>
    (window as PinlyDebugWindow)
      .__pinly!.stage()!
      .find('.image')
      .map((node) => node.image()?.naturalWidth ?? 0),
  )

/** 브라우저 캔버스로 만든 PNG */
async function png(page: Page, width: number, height: number, name = `${width}x${height}.png`) {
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
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

async function ready(page: Page) {
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
}

async function uploadFromDropzone(page: Page, file: Awaited<ReturnType<typeof png>>) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('canvas-dropzone').getByRole('button').click()
  await (await chooser).setFiles(file)
}

/** 선택 테두리(Transformer)가 붙은 요소 id */
const selectedIds = (page: Page) =>
  page.evaluate(() =>
    (window as PinlyDebugWindow).__pinly!.stage()!.find('Transformer').flatMap((t) => t.nodes().map((n) => n.id())),
  )

/**
 * 페이지 안에서 만든 파일로 이벤트를 보낸다.
 * drop 은 selector 요소(기본: 캔버스 영역)의 point(요소 기준 비율, 기본 가운데)에 놓고, paste 는 문서에 붙여넣는다
 */
async function dispatchWithFile(
  page: Page,
  kind: 'drop' | 'paste',
  width: number,
  height: number,
  { selector = 'main', point = [0.5, 0.5] }: { selector?: string; point?: [number, number] } = {},
) {
  await page.evaluate(
    async ([kind, w, h, selector, px, py]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
      const data = new DataTransfer()
      data.items.add(new File([blob], `${kind}.png`, { type: 'image/png' }))
      if (kind === 'paste') {
        document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
        return
      }
      const target = document.querySelector(selector as string)!
      const box = target.getBoundingClientRect()
      const init = {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
        clientX: box.left + box.width * (px as number),
        clientY: box.top + box.height * (py as number),
      }
      target.dispatchEvent(new DragEvent('dragover', init))
      target.dispatchEvent(new DragEvent('drop', init))
    },
    [kind, width, height, selector, point[0], point[1]] as const,
  )
}

/** 파일 count 개를 selector 요소의 point(요소 기준 비율)로 끌고 온다 (놓지 않는다). 포인터의 화면 좌표를 돌려준다 */
async function dragFilesOver(
  page: Page,
  count: number,
  { selector = 'main', point = [0.5, 0.5] }: { selector?: string; point?: [number, number] } = {},
) {
  return page.evaluate(
    ([count, selector, px, py]) => {
      const data = new DataTransfer()
      for (let i = 0; i < (count as number); i++) data.items.add(new File([''], `${i}.png`, { type: 'image/png' }))
      const target = document.querySelector(selector as string)!
      const box = target.getBoundingClientRect()
      const init = {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
        clientX: box.left + box.width * (px as number),
        clientY: box.top + box.height * (py as number),
      }
      target.dispatchEvent(new DragEvent('dragenter', init))
      target.dispatchEvent(new DragEvent('dragover', init))
      return { x: init.clientX, y: init.clientY }
    },
    [count, selector, point[0], point[1]] as const,
  )
}

/** 화면(캔버스 영역 기준 비율) 점의 문서 좌표 */
async function stagePointAt(page: Page, rx: number, ry: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const v = await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!)
  return { x: (box.width * rx - v.x) / v.scale, y: (box.height * ry - v.y) / v.scale }
}

test.beforeEach(async ({ page }) => {
  await page.goto(DEMO_URL)
  await ready(page)
})

test('드롭존으로 올린 첫 이미지는 원고 — 아트보드가 원고 크기가 되고 새로고침해도 남는다 (Phase 5 완료 기준)', async ({ page }) => {
  // when
  await uploadFromDropzone(page, await png(page, 1200, 800))

  // then
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  const loaded = await doc(page)
  expect(loaded.stage).toMatchObject({ width: 1200, height: 800 })
  expect(loaded.elements).toEqual([expect.objectContaining({ type: 'image', x: 0, y: 0, width: 1200, height: 800 })])
  await expect.poll(() => renderedImageWidths(page)).toEqual([1200])

  // 새 아트보드에 맞춰 화면을 다시 맞춘다
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const v = (await page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!))
  expect(v.x).toBeGreaterThanOrEqual(0)
  expect(v.x + 1200 * v.scale).toBeLessThanOrEqual(box.width)

  // when
  await page.reload()
  await ready(page)

  // then
  await expect.poll(() => renderedImageWidths(page)).toEqual([1200])
})

test('이미지 툴은 툴바 위 업로드 팝업을 열고, 파일에서 고른 참고 이미지는 화면 가운데에 원고 너비 30% 이내로 놓여 바로 선택된다', async ({ page }) => {
  // given
  await uploadFromDropzone(page, await png(page, 1200, 800))
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })
  const imageTool = toolbar.getByRole('button', { name: '이미지' })
  await expect(imageTool).toBeEnabled()

  // when
  await imageTool.click()

  // then — 툴바 바로 위
  const popup = page.getByRole('dialog', { name: '참고 이미지 올리기' })
  await expect(popup).toContainText('이미지를 여기로 끌어다 놓으세요')
  await expect(popup).toContainText('PNG, JPG · 최대 20MB')
  await expect(imageTool).toHaveAttribute('aria-pressed', 'true')
  const popupBox = (await popup.boundingBox())!
  const toolbarBox = (await toolbar.boundingBox())!
  expect(popupBox.y + popupBox.height).toBeLessThanOrEqual(toolbarBox.y)
  expect(popupBox.width).toBe(300)

  // when
  const chooser = page.waitForEvent('filechooser')
  await popup.getByRole('button', { name: '파일에서 선택' }).click()
  await (await chooser).setFiles(await png(page, 2000, 400))

  // then — 1200 × 30% = 360, 배율 360 / 2000 = 0.18
  await expect.poll(async () => (await images(page)).length).toBe(2)
  await expect(popup).toHaveCount(0)
  const loaded = await doc(page)
  expect(loaded.stage).toMatchObject({ width: 1200, height: 800 })
  const reference = loaded.elements[1]
  expect(reference).toMatchObject({ width: 360, height: 72 })
  const center = await stagePointAt(page, 0.5, 0.5)
  expect(Math.abs(reference.x + 180 - center.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(reference.y + 36 - center.y)).toBeLessThanOrEqual(1)
  await expect.poll(() => selectedIds(page)).toEqual([reference.id])
  await expect(toolbar.getByRole('button', { name: '선택' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => renderedImageWidths(page)).toEqual([1200, 2000])
})

test('업로드 팝업은 I 단축키로 열고 Esc·바깥 클릭으로 닫히며, 팝업에 놓은 이미지도 올라간다', async ({ page }) => {
  // given
  await uploadFromDropzone(page, await png(page, 1200, 800))
  const popup = page.getByRole('dialog', { name: '참고 이미지 올리기' })

  // when / then
  await page.keyboard.press('i')
  await expect(popup).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)

  await page.keyboard.press('i')
  await expect(popup).toBeVisible()
  await page.getByRole('heading', { name: '괜멋꿈' }).click()
  await expect(popup).toHaveCount(0)

  // when — 팝업 안에 놓기
  await page.keyboard.press('i')
  await dispatchWithFile(page, 'drop', 200, 100, { selector: '[data-testid="image-upload-dropzone"]' })

  // then
  await expect.poll(async () => (await images(page)).length).toBe(2)
  await expect(popup).toHaveCount(0)
})

test('빈 캔버스에 놓은 파일은 원고, 원고가 있는 캔버스에 놓은 파일은 놓은 지점이 가운데인 참고 이미지가 된다', async ({ page }) => {
  // when
  await dispatchWithFile(page, 'drop', 640, 480)

  // then
  await expect.poll(async () => (await doc(page)).stage.width).toBe(640)

  // when — 캔버스 영역의 오른쪽 위쯤에 놓는다
  await dispatchWithFile(page, 'drop', 100, 60, { point: [0.7, 0.3] })

  // then
  await expect.poll(async () => (await images(page)).length).toBe(2)
  const reference = (await images(page))[1]
  const dropped = await stagePointAt(page, 0.7, 0.3)
  expect(reference).toMatchObject({ width: 100, height: 60 })
  expect(Math.abs(reference.x + 50 - dropped.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(reference.y + 30 - dropped.y)).toBeLessThanOrEqual(1)
  await expect.poll(() => selectedIds(page)).toEqual([reference.id])
})

test('원고가 있는 캔버스에 참고 이미지를 끌고 오면 주황 바탕 오버레이와 포인터 옆 안내가 뜨고, 팝업 드롭존 위나 캔버스 밖에선 사라진다 (Figma D3)', async ({ page }) => {
  const workspace = page.locator('main')
  const hint = (text: string) => workspace.getByText(text, { exact: true })

  const overlayStyle = () =>
    workspace.evaluate((element) => {
      const style = getComputedStyle(element, '::after')
      return { border: style.borderTopStyle, radius: style.borderTopLeftRadius, background: style.backgroundColor }
    })

  // when — 빈 캔버스는 예전처럼 점선만 (원고로 들어간다)
  await dragFilesOver(page, 1)

  // then
  await expect(workspace).toHaveAttribute('data-dragging', 'artwork')
  expect(await overlayStyle()).toEqual({ border: 'dashed', radius: '16px', background: 'rgba(0, 0, 0, 0)' })
  await expect(workspace.getByText(/추가$/)).toHaveCount(0)

  // given — 원고를 올린 뒤
  await workspace.dispatchEvent('dragleave')
  await expect(workspace).not.toHaveAttribute('data-dragging')
  await uploadFromDropzone(page, await png(page, 1200, 800))

  // when — 두 장을 캔버스 왼쪽 위쯤으로 끈다
  const pointer = await dragFilesOver(page, 2, { point: [0.3, 0.3] })

  // then — 안내는 포인터 바로 아래, 이미지 툴은 선택 상태
  await expect(hint('참고 이미지 2장으로 추가')).toBeVisible()
  const box = (await hint('참고 이미지 2장으로 추가').boundingBox())!
  expect(box.x - pointer.x).toBeCloseTo(12, 0)
  expect(box.y - pointer.y).toBeCloseTo(20, 0)
  await expect(page.getByRole('toolbar', { name: '캔버스 툴' }).getByRole('button', { name: '이미지' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(workspace).toHaveAttribute('data-dragging', 'reference')
  expect(await overlayStyle()).toEqual({ border: 'dashed', radius: '12px', background: 'rgba(255, 247, 230, 0.4)' })

  // when — 오른쪽 아래 끝에서도 안내가 캔버스 안에 남는다
  await dragFilesOver(page, 1, { point: [0.995, 0.995] })

  // then
  const area = (await workspace.boundingBox())!
  const edge = (await hint('참고 이미지로 추가').boundingBox())!
  expect(edge.x + edge.width).toBeLessThanOrEqual(area.x + area.width - 15)
  expect(edge.y + edge.height).toBeLessThanOrEqual(area.y + area.height - 15)

  // when — 업로드 팝업의 드롭존 위로 옮기면 캔버스 오버레이는 사라진다 (Figma D2)
  await page.keyboard.press('i')
  await dragFilesOver(page, 1, { selector: '[data-testid="image-upload-dropzone"]' })

  // then
  await expect(workspace).not.toHaveAttribute('data-dragging')
  await expect(hint('참고 이미지로 추가')).toHaveCount(0)
})

test('붙여넣기(⌘V)는 클립보드 이미지를 올리지 않는다 — 요소 붙여넣기 몫이다', async ({ page }) => {
  // given
  await uploadFromDropzone(page, await png(page, 300, 300))

  // when
  await dispatchWithFile(page, 'paste', 100, 100)

  // then
  await page.waitForTimeout(300)
  expect(await images(page)).toHaveLength(1)
})

test('PNG·JPG 가 아니거나 20MB 를 넘는 파일은 툴바 위 토스트로 안내하고 올리지 않는다', async ({ page }) => {
  // when
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('canvas-dropzone').getByRole('button').click()
  await (await chooser).setFiles({ name: 'notes.webp', mimeType: 'image/webp', buffer: Buffer.from('hello') })

  // then
  const toast = page.getByRole('alert').filter({ hasText: '올리지 못했어요 · PNG, JPG만 최대 20MB까지 가능해요' })
  await expect(toast).toBeVisible()
  const toastBox = (await toast.boundingBox())!
  const toolbarBox = (await page.getByRole('toolbar', { name: '캔버스 툴' }).boundingBox())!
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(toolbarBox.y)
  expect(await images(page)).toHaveLength(0)
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()

  // when
  const bigChooser = page.waitForEvent('filechooser')
  await page.getByTestId('canvas-dropzone').getByRole('button').click()
  await (await bigChooser).setFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(20 * 1024 * 1024 + 1) })

  // then
  await expect(toast).toBeVisible()
  expect(await images(page)).toHaveLength(0)

  // 토스트는 5초 뒤 사라진다
  await expect(toast).toHaveCount(0, { timeout: 7000 })
})

test('원고를 올리고 핀을 찍은 뒤 ⌘Z 를 눌러도 원고와 핀이 사라지지 않는다', async ({ page }) => {
  // given — 원고를 올리고 핀 하나를 남긴다
  await uploadFromDropzone(page, await png(page, 1200, 800))
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  const stage = (await page.getByTestId('canvas-stage').boundingBox())!
  await page.keyboard.press('p')
  await page.mouse.click(stage.x + stage.width * 0.5, stage.y + stage.height * 0.5)
  await page.keyboard.type('여기 고쳐 주세요')
  await page.keyboard.press('Enter')
  const pin = page.getByRole('main').getByRole('button', { name: /^핀 #1( |$)/ })
  await expect(pin).toBeVisible()
  await page.keyboard.press('Escape')

  // when
  await page.keyboard.press('Control+KeyZ')

  // then — 원고 업로드는 되돌리기 기록에 없다
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  expect((await doc(page)).stage).toMatchObject({ width: 1200, height: 800 })
  expect(await images(page)).toHaveLength(1)
  await expect(pin).toBeVisible()
})

test('핀이 없을 때의 툴바 위 안내는 핀 툴일 때만 보인다', async ({ page }) => {
  // given — 원고를 올리면 핀 툴이 된다
  await uploadFromDropzone(page, await png(page, 600, 400))
  const guide = page.getByText('원하는 곳을 클릭해 핀을 남겨 보세요', { exact: true })

  // then
  await expect(guide).toBeVisible()

  // when / then — 선택·손·그리기 툴에서는 숨긴다
  for (const key of ['v', 'h', 'd']) {
    await page.keyboard.press(key)
    await expect(guide).toHaveCount(0)
  }

  // when / then — 핀 툴로 돌아오면 다시 보인다
  await page.keyboard.press('p')
  await expect(guide).toBeVisible()
})

test('핀 안내가 떠 있어도 툴바 툴팁이 안내에 가려지지 않는다', async ({ page }) => {
  // given — 핀 툴이라 안내가 보인다
  await uploadFromDropzone(page, await png(page, 600, 400))
  await expect(page.getByText('원하는 곳을 클릭해 핀을 남겨 보세요', { exact: true })).toBeVisible()
  const toolbar = page.getByRole('toolbar', { name: '캔버스 툴' })

  // 안내 글자 자리를 눌러도 핀이 찍힌다 (안내가 클릭을 가로채지 않는다)
  const guideBox = (await page.getByText('원하는 곳을 클릭해 핀을 남겨 보세요', { exact: true }).boundingBox())!
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.tagName,
      [guideBox.x + guideBox.width / 2, guideBox.y + guideBox.height / 2],
    ),
  ).toBe('CANVAS')

  for (const name of ['핀', '선택', '손', '그리기', '이미지']) {
    // when
    await toolbar.getByRole('button', { name, exact: true }).hover()
    const tooltip = toolbar.getByRole('tooltip').filter({ hasText: name })
    await expect(tooltip).toBeVisible()

    // then — 툴팁 가운데와 네 귀퉁이에서 맨 위에 그려진 것이 툴팁이다
    // (툴팁·안내는 pointer-events: none 이라 elementFromPoint 에 안 잡히므로 잴 때만 켠다)
    const onTop = await tooltip.evaluate((element) => {
      const guide = [...document.querySelectorAll('p')].find((p) => p.textContent === '원하는 곳을 클릭해 핀을 남겨 보세요')
      for (const target of [element, guide]) if (target) (target as HTMLElement).style.pointerEvents = 'auto'
      const r = element.getBoundingClientRect()
      const points = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]]
      return points.every(([fx, fy]) => element.contains(document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)))
    })
    expect(onTop, `${name} 툴팁`).toBe(true)
  }
})

test('카드 썸네일에 최신 행의 원고가 보이고, 새 라운드는 빈 캔버스로 시작한다', async ({ page }) => {
  // given
  await uploadFromDropzone(page, await png(page, 900, 1200))
  await expect(page.getByTestId('canvas-dropzone')).toHaveCount(0)
  const panel = page.getByRole('region', { name: '피드백 로그' })

  // then — 썸네일
  await expect(panel.getByRole('button', { name: '피드백 로그 1 열기' }).locator('img')).toBeVisible()

  // when
  await panel.getByRole('button', { name: '피드백 로그 1에 새 피드백 추가' }).click({ force: true })
  await expect(page).not.toHaveURL(/canvases\/demo$/)
  await ready(page)

  // then — 새 행은 비어 있고, 썸네일도 최신 행(빈 캔버스)을 따른다
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible()
  expect((await doc(page)).elements).toEqual([])
  await expect(panel.getByRole('button', { name: '피드백 로그 1 열기' }).locator('img')).toHaveCount(0)
})
