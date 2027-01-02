import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Shelf } from './shelf'

describe('a shelf', () => {
  it('fetches everything once, however often it is asked for', async () => {
    const fetch = vi.fn((id: string) => Promise.resolve(`the ${id}`))
    const shelf = new Shelf(fetch)
    await Promise.all([shelf.bring(['car', 'truck']), shelf.bring(['car'])])
    await shelf.bring(['car', 'truck'])
    expect(shelf.get('car')).toBe('the car')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('says so when something is used before it is there', () => {
    const shelf = new Shelf((id: string) => Promise.resolve(id))
    expect(() => shelf.get('car')).toThrow('car')
  })

  it('tries again after something got lost', async () => {
    const fetch = vi.fn((id: string) => Promise.resolve(id)).mockRejectedValueOnce(new Error('No signal'))
    const shelf = new Shelf(fetch)
    await expect(shelf.bring(['car'])).rejects.toThrow('No signal')
    await shelf.bring(['car'])
    expect(shelf.get('car')).toBe('car')
  })
})

describe('a download', () => {
  const file = (text: string) => ({ ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(text).buffer) })
  const missing = { ok: false }

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  const fresh = async (fetch: () => Promise<unknown>) => {
    const asked = vi.fn(fetch)
    vi.stubGlobal('fetch', asked)
    return { ...(await import('./download')), asked }
  }
  const read = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

  it('uses a file that was already on its way', async () => {
    const { prefetch, download, asked } = await fresh(() => Promise.resolve(file('bike')))
    prefetch('/bike')
    expect(read(await download('/bike'))).toBe('bike')
    expect(asked).toHaveBeenCalledTimes(1)
  })

  it('waits a moment and asks again when the signal drops', async () => {
    let tries = 0
    const { download, asked } = await fresh(() => {
      tries += 1
      return tries === 1 ? Promise.reject(new Error('No signal')) : Promise.resolve(tries === 2 ? missing : file('bike'))
    })
    const bike = download('/bike')
    await vi.runAllTimersAsync()
    expect(read(await bike)).toBe('bike')
    expect(asked).toHaveBeenCalledTimes(3)
  })

  it('gives up in the end, and says which file it was', async () => {
    const { download } = await fresh(() => Promise.resolve(missing))
    const bike = expect(download('/bike')).rejects.toThrow('/bike')
    await vi.runAllTimersAsync()
    await bike
  })

  it('reads a file that is folded into the page', async () => {
    const { download, asked } = await fresh(() => Promise.resolve(missing))
    expect(read(await download(`data:application/octet-stream;base64,${btoa('bike')}`))).toBe('bike')
    expect(asked).not.toHaveBeenCalled()
  })
})
