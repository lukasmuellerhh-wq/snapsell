type Level = 'info' | 'warn' | 'error'

interface LogPayload {
  itemId?: string
  userId?: string
  jobId?: string
  duration?: number
  error?: string
  stack?: string
  [key: string]: unknown
}

export function log(event: string, payload: LogPayload = {}, level: Level = 'info') {
  const parts = [`[${level === 'error' ? 'error' : 'event'}] ${event}`]
  if (payload.itemId) parts.push(`itemId=${payload.itemId}`)
  if (payload.userId) parts.push(`userId=${payload.userId}`)
  if (payload.jobId) parts.push(`jobId=${payload.jobId}`)
  if (payload.duration !== undefined) parts.push(`duration=${payload.duration}ms`)

  const extras = Object.entries(payload)
    .filter(([k]) => !['itemId', 'userId', 'jobId', 'duration', 'stack'].includes(k))
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
  if (extras.length) parts.push(...extras)

  const line = parts.join(' ')

  if (level === 'error') {
    console.error(line)
    if (payload.stack) console.error(payload.stack)
  } else if (level === 'warn') {
    console.warn(line)
  } else {
    console.log(line)
  }
}
