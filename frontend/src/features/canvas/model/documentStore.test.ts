import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_HISTORY, selectHasArtwork, useDocumentStore } from './documentStore'
import { finalizeStroke } from './stroke'
import { createEmptyDocument } from './types'

const store = () => useDocumentStore.getState()
const line = (id: string) => finalizeStroke([0, 0, 10, 10], { stroke: '#000', strokeWidth: 4 }, id)!

describe('documentStore', () => {
  beforeEach(() => store().reset())

  it('추가한 요소는 배열 끝(맨 앞 z-order)에 쌓인다', () => {
    // given
    store().load(createEmptyDocument())

    // when
    store().addElement(line('a'))
    store().addElement(line('b'))

    // then
    expect(store().document!.elements.map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('id 로 요소를 지운다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    store().addElement(line('b'))

    // when
    store().removeElement('a')

    // then
    expect(store().document!.elements.map((e) => e.id)).toEqual(['b'])
  })

  it('없는 id 를 지우면 문서 객체를 바꾸지 않는다 — 구독자가 다시 그리지 않도록', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    const before = store().document

    // when
    store().removeElement('nope')

    // then
    expect(store().document).toBe(before)
  })

  it('문서를 불러오기 전에는 추가를 무시한다', () => {
    // when
    store().addElement(line('a'))

    // then
    expect(store().document).toBeNull()
  })

  it('이미지가 있어야 원고가 있는 것으로 본다 — 선만 있으면 빈 캔버스다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))

    // then
    expect(selectHasArtwork(store())).toBe(false)

    // when
    store().addElement({
      type: 'image', id: 'i', s3Key: 'k', naturalWidth: 10, naturalHeight: 10, width: 10, height: 10,
      x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, locked: false,
    })

    // then
    expect(selectHasArtwork(store())).toBe(true)
  })

  const ids = () => store().document!.elements.map((e) => e.id)

  it('요소를 고치고, 없는 요소를 고치면 기록이 남지 않는다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))

    // when
    store().updateElement('a', { x: 30 })
    store().updateElement('nope', { x: 99 })

    // then
    expect(store().document!.elements[0].x).toBe(30)
    expect(store().past).toHaveLength(2)
  })

  it('맨 앞·맨 뒤로 보낸다. 이미 그 자리면 기록이 남지 않는다', () => {
    // given
    store().load(createEmptyDocument())
    for (const id of ['a', 'b', 'c']) store().addElement(line(id))

    // when / then
    store().reorder('a', 'front')
    expect(ids()).toEqual(['b', 'c', 'a'])
    store().reorder('a', 'back')
    expect(ids()).toEqual(['a', 'b', 'c'])

    const recorded = store().past.length
    store().reorder('a', 'back')
    expect(store().past).toHaveLength(recorded)
  })

  it('변경 한 번이 되돌리기 한 칸이고, 다시 하기로 돌아온다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    store().addElement(line('b'))

    // when / then
    store().undo()
    expect(ids()).toEqual(['a'])
    store().undo()
    expect(ids()).toEqual([])
    store().undo()
    expect(ids()).toEqual([])

    store().redo()
    store().redo()
    store().redo()
    expect(ids()).toEqual(['a', 'b'])
  })

  it('되돌린 뒤 새로 고치면 다시 하기 기록이 사라진다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    store().undo()

    // when
    store().addElement(line('b'))
    store().redo()

    // then
    expect(ids()).toEqual(['b'])
  })

  it(`되돌리기는 ${MAX_HISTORY}칸까지만 남는다`, () => {
    // given
    store().load(createEmptyDocument())

    // when
    for (let i = 0; i <= MAX_HISTORY; i++) store().addElement(line(`e${i}`))

    // then
    expect(store().past).toHaveLength(MAX_HISTORY)
  })

  it('불러오면 기록과 revision 이 비워지고, 변경과 되돌리기마다 revision 이 오른다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    expect(store().revision).toBe(1)
    store().undo()
    expect(store().revision).toBe(2)

    // when
    store().load(createEmptyDocument())

    // then
    expect(store()).toMatchObject({ revision: 0, past: [], future: [] })
  })

  it('모르는 스키마 버전은 읽기 전용이라 변경이 무시된다', () => {
    // given
    store().load({ ...createEmptyDocument(), schemaVersion: 99 })

    // when
    store().addElement(line('a'))

    // then
    expect(store().readOnly).toBe(true)
    expect(ids()).toEqual([])
    expect(store().revision).toBe(0)
  })

  it('넣은 이미지의 id 를 돌려주고, 고칠 수 없는 문서면 null 을 돌려준다', () => {
    // given
    store().load(createEmptyDocument())
    const image = { s3Key: 'k', naturalWidth: 800, naturalHeight: 1200 }

    // when
    const id = store().addImage(image, { x: 0, y: 0 })

    // then
    expect(store().document!.elements.map((element) => element.id)).toEqual([id])

    // when
    store().setEditPermission(false)

    // then
    expect(store().addImage(image, { x: 0, y: 0 })).toBeNull()
  })

  it('원고(첫 이미지)를 올리면 아트보드가 원고 크기가 되고, 되돌리기 기록이 새로 시작돼 되돌려도 빠지지 않는다', () => {
    // given
    store().load(createEmptyDocument())

    // when
    store().addImage({ s3Key: 'k', naturalWidth: 800, naturalHeight: 1200 }, { x: 0, y: 0 })

    // then
    expect(store().document!.stage).toMatchObject({ width: 800, height: 1200 })
    expect(selectHasArtwork(store())).toBe(true)
    expect(store().past).toHaveLength(0)

    // when
    store().undo()

    // then
    expect(store().document!.stage).toMatchObject({ width: 800, height: 1200 })
    expect(selectHasArtwork(store())).toBe(true)
  })

  it('원고 다음에 넣은 참고 이미지는 되돌리기 한 칸이다', () => {
    // given
    store().load(createEmptyDocument())
    store().addImage({ s3Key: 'manuscript', naturalWidth: 800, naturalHeight: 1200 }, { x: 0, y: 0 })

    // when
    store().addImage({ s3Key: 'reference', naturalWidth: 200, naturalHeight: 200 }, { x: 400, y: 600 })
    store().undo()

    // then — 참고 이미지만 빠지고 원고는 남는다
    expect(store().document!.elements).toHaveLength(1)
    expect(store().document!.stage).toMatchObject({ width: 800, height: 1200 })
  })

  it('원고는 지울 수 없다 — 원고만 지우면 아무 일도 없고, 함께 고른 참고 이미지만 지워진다', () => {
    // given
    store().load(createEmptyDocument())
    const artwork = store().addImage({ s3Key: 'manuscript', naturalWidth: 800, naturalHeight: 1200 }, { x: 0, y: 0 })!
    const reference = store().addImage({ s3Key: 'reference', naturalWidth: 200, naturalHeight: 200 }, { x: 400, y: 600 })!
    const before = store().document

    // when
    store().removeElement(artwork)

    // then — 문서도 기록도 그대로
    expect(store().document).toBe(before)
    expect(store().past).toHaveLength(1)

    // when
    store().removeElements([artwork, reference])

    // then
    expect(store().document!.elements.map((element) => element.id)).toEqual([artwork])
    expect(selectHasArtwork(store())).toBe(true)
  })

  it('여러 요소를 한 번에 고치거나 지우면 되돌리기 한 칸이다', () => {
    // given
    store().load(createEmptyDocument())
    for (const id of ['a', 'b', 'c']) store().addElement(line(id))
    const recorded = store().past.length

    // when
    store().updateElements([
      { id: 'a', patch: { x: 10 } },
      { id: 'b', patch: { x: 20 } },
    ])
    store().removeElements(['a', 'c', 'nope'])

    // then
    expect(ids()).toEqual(['b'])
    expect(store().document!.elements[0].x).toBe(20)
    expect(store().past).toHaveLength(recorded + 2)

    // when
    store().undo()

    // then
    expect(ids()).toEqual(['a', 'b', 'c'])
    expect(store().document!.elements.map((e) => e.x)).toEqual([10, 20, 0])
  })

  it('없는 요소만 고치거나 지우면 기록이 남지 않는다', () => {
    // given
    store().load(createEmptyDocument())
    store().addElement(line('a'))
    const recorded = store().past.length

    // when
    store().updateElements([{ id: 'nope', patch: { x: 1 } }])
    store().removeElements(['nope'])

    // then
    expect(store().past).toHaveLength(recorded)
  })

  it('고칠 권한이 없으면 읽기 전용이고, 권한이 생기면 다시 고칠 수 있다', () => {
    // given
    store().load(createEmptyDocument())

    // when
    store().setEditPermission(false)
    store().addElement(line('a'))

    // then
    expect(store()).toMatchObject({ readOnly: true, readOnlyReason: 'permission' })
    expect(ids()).toEqual([])

    // when
    store().setEditPermission(true)
    store().addElement(line('a'))

    // then
    expect(store()).toMatchObject({ readOnly: false, readOnlyReason: null })
    expect(ids()).toEqual(['a'])
  })

  it('모르는 버전은 권한이 있어도 읽기 전용으로 남는다', () => {
    // given
    store().load({ ...createEmptyDocument(), schemaVersion: 99 })

    // when
    store().setEditPermission(true)

    // then
    expect(store()).toMatchObject({ readOnly: true, readOnlyReason: 'version' })
  })
})
