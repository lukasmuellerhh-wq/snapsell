import { describe, it, expect, vi, beforeEach } from 'vitest'
import { log } from './logger'

describe('logger', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('writes [event] prefix for info level', () => {
    log('publish.started', { itemId: 'abc123' })
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('[event] publish.started')
    )
  })

  it('includes itemId in the log line', () => {
    log('publish.started', { itemId: 'abc123' })
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('itemId=abc123')
    )
  })

  it('includes jobId when provided', () => {
    log('publish.queued', { itemId: 'abc', jobId: 'job-xyz' })
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('jobId=job-xyz')
    )
  })

  it('includes duration when provided', () => {
    log('analyze.done', { duration: 1500 })
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('duration=1500ms')
    )
  })

  it('writes [error] prefix for error level', () => {
    log('analyze.failed', { error: 'timeout' }, 'error')
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('[error] analyze.failed')
    )
  })

  it('logs stack trace separately on error level', () => {
    log('analyze.failed', { error: 'boom', stack: 'Error: boom\n  at fn' }, 'error')
    expect(console.error).toHaveBeenCalledTimes(2)
    expect(console.error).toHaveBeenNthCalledWith(2, 'Error: boom\n  at fn')
  })

  it('uses console.warn for warn level', () => {
    log('item.slow', {}, 'warn')
    expect(console.warn).toHaveBeenCalled()
  })

  it('works with empty payload', () => {
    expect(() => log('item.saved')).not.toThrow()
  })

  it('does not include stack in the main log line', () => {
    log('analyze.failed', { error: 'boom', stack: 'Error: boom' }, 'error')
    const firstCall = vi.mocked(console.error).mock.calls[0][0] as string
    expect(firstCall).not.toContain('stack=')
  })

  it('serialises extra payload fields as JSON', () => {
    log('publish.started', { itemId: 'x', price: 25 })
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('price=25')
    )
  })
})
