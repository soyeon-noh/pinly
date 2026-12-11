import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConflictError } from '../../../shared/api'
import { createEmptyDocument } from '../model/types'
import { AUTOSAVE_DELAY_MS, createAutosaver, type SaveStatus } from './autosaver'

describe('createAutosaver', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const doc = () => createEmptyDocument()

  function setup(save = vi.fn(async () => {})) {
    const statuses: SaveStatus[] = []
    const autosaver = createAutosaver({ save, onStatus: (status) => statuses.push(status) })
    return { autosaver, save, statuses, last: () => statuses.at(-1) }
  }

  it('연달아 바꿔도 마지막 변경 뒤 한 번만, 최신 문서를 저장한다', async () => {
    // given
    const { autosaver, save, last } = setup()
    const latest = doc()

    // when
    autosaver.change(doc())
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1)
    autosaver.change(latest)
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1)

    // then — 아직 기다리는 중
    expect(save).not.toHaveBeenCalled()
    expect(last()).toBe('pending')

    // when
    await vi.advanceTimersByTimeAsync(1)

    // then
    expect(save).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledWith(latest)
    expect(last()).toBe('saved')
  })

  it('flush 는 기다리지 않고 저장하고, 바뀐 것이 없으면 저장하지 않는다', async () => {
    // given
    const { autosaver, save } = setup()

    // when
    autosaver.flush()
    await vi.runAllTimersAsync()

    // then
    expect(save).not.toHaveBeenCalled()

    // when
    autosaver.change(doc())
    autosaver.flush()

    // then
    expect(save).toHaveBeenCalledOnce()
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledOnce()
  })

  it('저장은 한 번에 하나만 나가고, 그동안 생긴 변경은 끝난 뒤 저장한다', async () => {
    // given
    let finishFirst = () => {}
    const save = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(undefined)
    const { autosaver, last } = setup(save)
    const second = doc()

    // when — 첫 저장이 끝나기 전에 바꾸고 flush
    autosaver.change(doc())
    autosaver.flush()
    autosaver.change(second)
    autosaver.flush()

    // then
    expect(save).toHaveBeenCalledOnce()

    // when
    finishFirst()
    await vi.advanceTimersByTimeAsync(0)

    // then
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith(second)
    expect(last()).toBe('saved')
  })

  it('실패하면 변경을 잃지 않고, flush 로 다시 시도할 수 있다', async () => {
    // given
    const save = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error('네트워크')).mockResolvedValue(undefined)
    const { autosaver, last } = setup(save)
    const document = doc()

    // when
    autosaver.change(document)
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)

    // then
    expect(last()).toBe('failed')

    // when
    autosaver.flush()
    await vi.advanceTimersByTimeAsync(0)

    // then
    expect(save).toHaveBeenLastCalledWith(document)
    expect(last()).toBe('saved')
  })

  it('충돌하면 더 저장하지 않는다 — 다른 곳의 변경을 덮어쓰면 안 된다', async () => {
    // given
    const save = vi.fn<() => Promise<void>>().mockRejectedValue(new ConflictError('t'))
    const { autosaver, last } = setup(save)

    // when
    autosaver.change(doc())
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    autosaver.change(doc())
    autosaver.flush()
    await vi.runAllTimersAsync()

    // then
    expect(last()).toBe('conflict')
    expect(save).toHaveBeenCalledOnce()
  })

  it('dispose 는 남은 변경을 바로 저장하고 이후 상태를 알리지 않는다', async () => {
    // given
    const { autosaver, save, statuses } = setup()
    autosaver.change(doc())

    // when
    autosaver.dispose()
    const count = statuses.length
    await vi.runAllTimersAsync()

    // then
    expect(save).toHaveBeenCalledOnce()
    expect(statuses).toHaveLength(count)
  })
})
