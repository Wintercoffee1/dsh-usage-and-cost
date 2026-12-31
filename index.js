/**
 * Host half of the usage-cost bundle.
 *
 * Reads the live-preferred session corpus through `ctx.sessionQuery`, folds
 * provider-reported token usage by model, local day and turn, and serves the
 * result to the Client half on a same-origin route. No model-visible content
 * or prompt section is added.
 *
 * Pricing supports both the original flat rate and peak/off-peak rates. A
 * configurable time zone, weekday set and clock windows decide which rate
 * applies to each settled usage sample.
 */

export const inject = ['webServer', 'sessionQuery']

const ROUTE_PATH = '/api/usage-cost/stats'
const SAVE_ROUTE_PATH = '/api/usage-cost/prices'
const CACHE_TTL_MS = 15000
const READ_CONCURRENCY = 4
const TOKENS_PER_PRICE_UNIT = 1_000_000
const MAX_SAVE_BODY_BYTES = 16 * 1024
const DEFAULT_PEAK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const DEFAULT_PEAK_WINDOWS = ['09:00-12:00', '14:00-18:00']

const WEEKDAY_INDEX = {
  sun: 6,
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
}

const DAY_ALIASES = {
  mon: 0, monday: 0, '周一': 0, '星期一': 0,
  tue: 1, tuesday: 1, '周二': 1, '星期二': 1,
  wed: 2, wednesday: 2, '周三': 2, '星期三': 2,
  thu: 3, thursday: 3, '周四': 3, '星期四': 3,
  fri: 4, friday: 4, '周五': 4, '星期五': 4,
  sat: 5, saturday: 5, '周六': 5, '星期六': 5,
  sun: 6, sunday: 6, '周日': 6, '周天': 6, '星期日': 6, '星期天': 6,
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

class SaveRequestError extends Error {
  constructor(code, status = 400) {
    super(code)
    this.name = 'SaveRequestError'
    this.code = code
    this.status = status
  }
}

function strictNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function parseRateSetForSave(raw) {
  if (!isObject(raw)) return undefined
  const input = strictNonNegative(raw.input)
  const output = strictNonNegative(raw.output)
  if (input === undefined || output === undefined) return undefined
  const cacheRead = raw.cacheRead === undefined ? input : strictNonNegative(raw.cacheRead)
  const cacheWrite = raw.cacheWrite === undefined ? input : strictNonNegative(raw.cacheWrite)
  if (cacheRead === undefined || cacheWrite === undefined) return undefined
  return { input, cacheRead, cacheWrite, output }
}

function isValidModelKey(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 512
    && value !== '__proto__'
    && value !== 'prototype'
    && value !== 'constructor'
    && !/[\u0000-\u001f\u007f]/.test(value)
}

async function readJsonBody(req) {
  let size = 0
  const chunks = []
  for await (const part of req) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    size += chunk.length
    if (size > MAX_SAVE_BODY_BYTES) throw new SaveRequestError('payload-too-large', 413)
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new SaveRequestError('invalid-request', 400)
  }
}

async function saveModelPrice(ctx, body) {
  if (!isObject(body)) throw new SaveRequestError('invalid-request', 400)
  const model = typeof body.model === 'string' ? body.model.trim() : ''
  if (!isValidModelKey(model)) throw new SaveRequestError('invalid-model', 400)
  const peak = parseRateSetForSave(body.peak)
  const offPeak = parseRateSetForSave(body.offPeak)
  if (peak === undefined || offPeak === undefined) throw new SaveRequestError('invalid-price', 400)

  const entry = ctx.fiber?.entry
  const editor = ctx.get('configEditor')
  if (entry === undefined || editor === undefined) throw new SaveRequestError('config-not-supported', 503)

  await editor.edit(entry, current => {
    const prices = isObject(current.prices) ? { ...current.prices } : {}
    prices[model] = { peak, offPeak }
    return { ...current, prices }
  })
}

async function handleSave(req, res, ctx) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'POST')
    res.end(JSON.stringify({ error: 'method-not-allowed' }))
    return
  }
  try {
    const body = await readJsonBody(req)
    await saveModelPrice(ctx, body)
    res.statusCode = 200
    res.end(JSON.stringify({ ok: true }))
  } catch (error) {
    if (error instanceof SaveRequestError) {
      res.statusCode = error.status
      res.end(JSON.stringify({ error: error.code }))
      return
    }
    res.statusCode = 500
    res.end(JSON.stringify({ error: 'save-failed' }))
  }
}

function finiteNonNegative(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

function count(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function parseDay(value) {
  if (typeof value !== 'string') return undefined
  return DAY_ALIASES[value.trim().toLowerCase()]
}

function parseWindow(value) {
  if (typeof value !== 'string') return undefined
  const match = /^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*$/.exec(value)
  if (match === null) return undefined
  const [startHour, startMinute, endHour, endMinute] = match.slice(1).map(Number)
  if (startHour < 0 || startHour > 24 || endHour < 0 || endHour > 24) return undefined
  if (startMinute < 0 || startMinute > 59 || endMinute < 0 || endMinute > 59) return undefined
  if (startHour === 24 && startMinute !== 0) return undefined
  if (endHour === 24 && endMinute !== 0) return undefined
  const start = startHour * 60 + startMinute
  const end = endHour * 60 + endMinute
  if (start >= end || end > 1440) return undefined
  return { start, end }
}

function normalizeSchedule(raw) {
  const input = isObject(raw) ? raw : {}
  const dayValues = Array.isArray(input.days) ? input.days : DEFAULT_PEAK_DAYS
  const windowValues = Array.isArray(input.windows) ? input.windows : DEFAULT_PEAK_WINDOWS
  const days = new Set()
  for (const value of dayValues) {
    const index = parseDay(value)
    if (index !== undefined) days.add(index)
  }
  const windows = []
  for (const value of windowValues) {
    const window = parseWindow(value)
    if (window !== undefined) windows.push(window)
  }
  return { days, windows }
}

function isPeak(parts, schedule) {
  return schedule.days.has(parts.weekday)
    && schedule.windows.some(window => parts.minutes >= window.start && parts.minutes < window.end)
}

function resolveTimeZone(value) {
  const fallback = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const candidate = typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(0)
    return candidate
  } catch {
    return fallback
  }
}

/** Zoned calendar/clock parts with a per-minute cache for one aggregate build. */
function createClock(timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const cache = new Map()
  return {
    partsAt(time) {
      const minuteKey = Math.floor(time / 60_000)
      const cached = cache.get(minuteKey)
      if (cached !== undefined) return cached
      const raw = {}
      for (const part of formatter.formatToParts(new Date(time))) {
        if (part.type !== 'literal') raw[part.type] = part.value
      }
      const year = Number(raw.year)
      const month = Number(raw.month)
      const day = Number(raw.day)
      const hour = Number(raw.hour) % 24
      const minute = Number(raw.minute)
      const weekday = WEEKDAY_INDEX[String(raw.weekday ?? '').slice(0, 3).toLowerCase()] ?? 0
      const parts = {
        year,
        month,
        day,
        weekday,
        minutes: hour * 60 + minute,
        key: `${year}-${pad2(month)}-${pad2(day)}`,
      }
      cache.set(minuteKey, parts)
      return parts
    },
  }
}

function normalizeRateSet(raw) {
  if (!isObject(raw)) return undefined
  const input = finiteNonNegative(raw.input, 0)
  return {
    input,
    cacheRead: finiteNonNegative(raw.cacheRead, input),
    cacheWrite: finiteNonNegative(raw.cacheWrite, input),
    output: finiteNonNegative(raw.output, 0),
  }
}

function normalizePriceEntry(raw) {
  if (!isObject(raw)) return undefined
  if (isObject(raw.peak) || isObject(raw.offPeak)) {
    return {
      timeBased: true,
      peak: normalizeRateSet(raw.peak),
      offPeak: normalizeRateSet(raw.offPeak),
    }
  }
  const flat = normalizeRateSet(raw)
  return flat === undefined ? undefined : { timeBased: false, flat }
}

function normalizePrices(raw) {
  const prices = {}
  if (!isObject(raw)) return prices
  for (const [key, value] of Object.entries(raw)) {
    const entry = normalizePriceEntry(value)
    if (entry !== undefined) prices[key] = entry
  }
  return prices
}

function lookupPrice(prices, provider, model) {
  return prices[`${provider}/${model}`] ?? prices[model] ?? prices['*']
}

function emptyUsage() {
  return {
    uncachedInputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
  }
}

function addUsage(target, source, sign = 1) {
  target.uncachedInputTokens += sign * source.uncachedInputTokens
  target.cacheReadTokens += sign * source.cacheReadTokens
  target.cacheWriteTokens += sign * source.cacheWriteTokens
  target.outputTokens += sign * source.outputTokens
}

function totalTokens(usage) {
  return usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens
}

function isZeroUsage(usage) {
  return usage.uncachedInputTokens === 0
    && usage.cacheReadTokens === 0
    && usage.cacheWriteTokens === 0
    && usage.outputTokens === 0
}

function bucketsFrom(usage) {
  if (!isObject(usage)) return undefined
  const uncachedInputTokens = count(usage.inputTokens)
  const outputTokens = count(usage.outputTokens)
  if (uncachedInputTokens === undefined || outputTokens === undefined) return undefined
  return {
    uncachedInputTokens,
    cacheReadTokens: count(usage.cacheReadTokens) ?? 0,
    cacheWriteTokens: count(usage.cacheWriteTokens) ?? 0,
    outputTokens,
  }
}

function streamChunk(record) {
  if (!isObject(record)) return undefined
  return isObject(record.chunk) ? record.chunk : record
}

function lastStreamChunk(stream, type) {
  if (!Array.isArray(stream)) return undefined
  for (let index = stream.length - 1; index >= 0; index--) {
    const chunk = streamChunk(stream[index])
    if (chunk?.type === type) return chunk
  }
  return undefined
}

function usageOf(event) {
  if (event.type === 'assistant/message' && event.data?.usage !== undefined) return event.data.usage
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined
  return lastStreamChunk(event.data?.stream, 'usage')?.usage
}

function routeOfMessage(message) {
  const source = message?.source
  if (typeof source?.provider !== 'string' || source.provider === '') return undefined
  if (typeof source?.model !== 'string' || source.model === '') return undefined
  return { provider: source.provider, model: source.model }
}

function routeOfStream(stream) {
  const response = lastStreamChunk(stream, 'finish')?.replayState?.response
  if (typeof response?.provider !== 'string' || response.provider === '') return undefined
  if (typeof response?.model !== 'string' || response.model === '') return undefined
  return { provider: response.provider, model: response.model }
}

function modelKey(provider, model) {
  return `${provider}/${model}`
}

function addDaysToKey(key, days) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function monthStartKey(year, month) {
  return `${year}-${pad2(month)}-01`
}

function nextMonthStartKey(year, month) {
  return month === 12 ? `${year + 1}-01-01` : `${year}-${pad2(month + 1)}-01`
}

function addModelUsage(models, provider, model, usage, period, sign) {
  const key = modelKey(provider, model)
  let entry = models.get(key)
  if (entry === undefined) {
    if (sign < 0) return
    entry = { provider, model, periods: { peak: emptyUsage(), offPeak: emptyUsage() } }
    models.set(key, entry)
  }
  addUsage(entry.periods[period], usage, sign)
  if (isZeroUsage(entry.periods.peak) && isZeroUsage(entry.periods.offPeak)) models.delete(key)
}

function addDailyUsage(daily, dayKey, provider, model, usage, period, sign) {
  let day = daily.get(dayKey)
  if (day === undefined) {
    if (sign < 0) return
    day = { models: new Map() }
    daily.set(dayKey, day)
  }
  addModelUsage(day.models, provider, model, usage, period, sign)
  if (day.models.size === 0) daily.delete(dayKey)
}

/**
 * Fold one session's own (non-inherited) events into per-turn model usage and
 * the shared per-day model usage. The replacement rules mirror the shipped
 * tokenUsage projection so a retried or streamed attempt is counted once.
 */
function processSession(events, inheritedEventCount, daily, clock, schedule) {
  const turns = new Map()
  let currentRoute
  let latestRoute
  let last

  const ensureTurn = (turn) => {
    let entry = turns.get(turn)
    if (entry === undefined) {
      entry = { turn, ended: false, models: new Map() }
      turns.set(turn, entry)
    }
    return entry
  }

  const start = Math.max(0, Math.min(events.length, finiteNonNegative(inheritedEventCount, 0)))
  for (let index = start; index < events.length; index++) {
    const event = events[index]
    if (!isObject(event)) continue

    if (event.type === 'request/context') {
      if (typeof event.data?.provider === 'string' && event.data.provider !== ''
        && typeof event.data?.model === 'string' && event.data.model !== '') {
        currentRoute = { provider: event.data.provider, model: event.data.model }
        latestRoute = currentRoute
      }
      continue
    }

    if (event.type === 'request/header') {
      const config = event.data?.header?.config
      if (typeof config?.provider === 'string' && config.provider !== ''
        && typeof config?.model === 'string' && config.model !== '') {
        currentRoute = { provider: config.provider, model: config.model }
        latestRoute = currentRoute
      }
      continue
    }

    if (event.type === 'model/selection') {
      if (typeof event.data?.provider === 'string' && event.data.provider !== ''
        && typeof event.data?.model === 'string' && event.data.model !== '') {
        currentRoute = { provider: event.data.provider, model: event.data.model }
        latestRoute = currentRoute
      }
      continue
    }

    if (event.type === 'turn/start') {
      if (Number.isInteger(event.data?.turn)) ensureTurn(event.data.turn)
      continue
    }

    if (event.type === 'turn/end') {
      if (Number.isInteger(event.data?.turn)) ensureTurn(event.data.turn).ended = true
      continue
    }

    if (event.type === 'llm/retry-started') {
      if (last !== undefined && last.turn === event.data?.turn && last.step === event.data?.step) last = undefined
      continue
    }

    if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') continue

    const usage = bucketsFrom(usageOf(event))
    if (usage === undefined) continue
    const turn = event.data?.turn
    const step = event.data?.step
    if (!Number.isInteger(turn) || !Number.isInteger(step)) continue

    let route = event.type === 'assistant/message' ? routeOfMessage(event.data?.message) : undefined
    route ??= currentRoute
    route ??= routeOfStream(event.data?.stream)
    route ??= { provider: 'unknown', model: 'unknown' }
    latestRoute = route

    const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : Date.now()
    const parts = clock.partsAt(time)
    const dayKey = parts.key
    const period = isPeak(parts, schedule) ? 'peak' : 'offPeak'
    const previous = last !== undefined && last.turn === turn && last.step === step ? last : undefined
    if (previous !== undefined) {
      const previousTurn = turns.get(previous.turn)
      if (previousTurn !== undefined) {
        addModelUsage(previousTurn.models, previous.route.provider, previous.route.model, previous.usage, previous.period, -1)
      }
      addDailyUsage(daily, previous.dayKey, previous.route.provider, previous.route.model, previous.usage, previous.period, -1)
    }

    const turnEntry = ensureTurn(turn)
    addModelUsage(turnEntry.models, route.provider, route.model, usage, period, 1)
    addDailyUsage(daily, dayKey, route.provider, route.model, usage, period, 1)

    const attemptFinished = event.type === 'assistant/attempt'
      && lastStreamChunk(event.data?.stream, 'finish') !== undefined
    last = attemptFinished ? undefined : { turn, step, usage, route, time, dayKey, period }
  }

  return { turns, latestRoute }
}

async function buildAggregate(ctx, schedule, timeZone) {
  const clock = createClock(timeZone)
  const records = await ctx.sessionQuery.listSessions()
  const daily = new Map()
  const sessions = new Map()
  let next = 0
  let readable = 0
  let failed = 0

  async function worker() {
    while (true) {
      const index = next++
      if (index >= records.length) return
      const record = records[index]
      try {
        const snapshot = await ctx.sessionQuery.readSession(record.header.id)
        const events = Array.isArray(snapshot.events) ? snapshot.events : []
        const { turns, latestRoute } = processSession(events, snapshot.inheritedEventCount, daily, clock, schedule)
        if (turns.size > 0 || latestRoute !== undefined) sessions.set(record.header.id, { turns, latestRoute })
        readable++
      } catch {
        // One unreadable session must not hide the others.
        failed++
      }
    }
  }

  const workerCount = Math.min(READ_CONCURRENCY, Math.max(1, records.length))
  await Promise.all(Array.from({ length: workerCount }, () => worker()))
  return {
    clock,
    daily,
    sessions,
    sessionsTotal: records.length,
    sessionsReadable: readable,
    sessionsFailed: failed,
  }
}

function costOf(usage, price) {
  return (
    usage.uncachedInputTokens * price.input
    + usage.cacheReadTokens * price.cacheRead
    + usage.cacheWriteTokens * price.cacheWrite
    + usage.outputTokens * price.output
  ) / TOKENS_PER_PRICE_UNIT
}

function summarizeModels(models, prices) {
  const entries = []
  const totals = emptyUsage()
  const missingModels = []
  const missingPrices = []
  let cost = 0

  for (const entry of models.values()) {
    const price = lookupPrice(prices, entry.provider, entry.model)
    const timeBased = price?.timeBased === true
    const segments = []
    const key = modelKey(entry.provider, entry.model)

    const addSegment = (period, usage, rate) => {
      if (isZeroUsage(usage)) return
      const configured = rate !== undefined
      const segmentCost = configured ? costOf(usage, rate) : 0
      segments.push({
        period,
        configured,
        cost: segmentCost,
        usage: { ...usage, totalTokens: totalTokens(usage) },
      })
      if (!configured) {
        missingPrices.push({ key, provider: entry.provider, model: entry.model, period })
      }
    }

    if (timeBased) {
      addSegment('peak', entry.periods.peak, price.peak)
      addSegment('offPeak', entry.periods.offPeak, price.offPeak)
    } else {
      const combined = emptyUsage()
      addUsage(combined, entry.periods.peak, 1)
      addUsage(combined, entry.periods.offPeak, 1)
      addSegment('flat', combined, price?.flat)
    }
    if (segments.length === 0) continue

    const modelUsage = emptyUsage()
    let modelCost = 0
    let modelConfigured = true
    for (const segment of segments) {
      addUsage(modelUsage, segment.usage, 1)
      modelCost += segment.cost
      if (!segment.configured) modelConfigured = false
    }

    entries.push({
      key,
      provider: entry.provider,
      model: entry.model,
      configured: modelConfigured,
      timeBased,
      cost: modelCost,
      usage: { ...modelUsage, totalTokens: totalTokens(modelUsage) },
      segments,
    })
    addUsage(totals, modelUsage, 1)
    cost += modelCost
    if (!modelConfigured) missingModels.push(key)
  }

  entries.sort((left, right) => (
    right.cost - left.cost
    || right.usage.totalTokens - left.usage.totalTokens
    || left.model.localeCompare(right.model)
  ))

  return {
    cost,
    usage: { ...totals, totalTokens: totalTokens(totals) },
    models: entries,
    missingModels: [...new Set(missingModels)],
    missingPrices,
    configured: missingPrices.length === 0,
    timeBased: entries.some(entry => entry.timeBased),
  }
}

function periodSummary(daily, startKey, endExclusiveKey, prices) {
  const models = new Map()
  for (const [dayKey, day] of daily.entries()) {
    if (dayKey < startKey || dayKey >= endExclusiveKey) continue
    for (const entry of day.models.values()) {
      addModelUsage(models, entry.provider, entry.model, entry.periods.peak, 'peak', 1)
      addModelUsage(models, entry.provider, entry.model, entry.periods.offPeak, 'offPeak', 1)
    }
  }
  return {
    startDate: startKey,
    endDate: addDaysToKey(endExclusiveKey, -1),
    ...summarizeModels(models, prices),
  }
}

function publicPrice(price) {
  if (price === undefined) return null
  const cloneRate = rate => rate === undefined ? null : { ...rate }
  if (price.timeBased) {
    return {
      timeBased: true,
      peak: cloneRate(price.peak),
      offPeak: cloneRate(price.offPeak),
    }
  }
  return { timeBased: false, flat: cloneRate(price.flat) }
}

function buildResponse(aggregate, sessionId, currency, prices, schedule, timeZone, nowMs, fallbackModel) {
  const nowParts = aggregate.clock.partsAt(nowMs)
  const dayStart = nowParts.key
  const dayEndExclusive = addDaysToKey(dayStart, 1)
  const weekStart = addDaysToKey(dayStart, -nowParts.weekday)
  const weekEndExclusive = addDaysToKey(weekStart, 7)
  const monthStart = monthStartKey(nowParts.year, nowParts.month)
  const monthEndExclusive = nextMonthStartKey(nowParts.year, nowParts.month)

  const periods = {
    day: periodSummary(aggregate.daily, dayStart, dayEndExclusive, prices),
    week: periodSummary(aggregate.daily, weekStart, weekEndExclusive, prices),
    month: periodSummary(aggregate.daily, monthStart, monthEndExclusive, prices),
  }

  let currentTurn = null
  const session = sessionId === undefined ? undefined : aggregate.sessions.get(sessionId)
  const turns = session?.turns
  if (turns !== undefined && turns.size > 0) {
    let latest = -Infinity
    for (const turn of turns.keys()) {
      if (turn > latest) latest = turn
    }
    const entry = turns.get(latest)
    currentTurn = {
      turn: latest,
      completed: entry.ended,
      ...summarizeModels(entry.models, prices),
    }
  }

  let currentRoute = session?.latestRoute
  if (currentRoute === undefined && currentTurn !== null && currentTurn.models.length > 0) {
    const first = currentTurn.models[0]
    currentRoute = { provider: first.provider, model: first.model }
  }
  if (currentRoute === undefined && sessionId !== undefined && fallbackModel !== undefined) {
    currentRoute = fallbackModel
  }
  const currentModel = currentRoute === undefined
    ? null
    : { key: modelKey(currentRoute.provider, currentRoute.model), provider: currentRoute.provider, model: currentRoute.model }
  const currentPricing = currentModel === null
    ? null
    : publicPrice(lookupPrice(prices, currentModel.provider, currentModel.model))

  return {
    generatedAt: nowMs,
    currency,
    timezone: timeZone,
    currentPeriod: isPeak(nowParts, schedule) ? 'peak' : 'offPeak',
    sessionId: sessionId ?? null,
    currentTurn,
    currentModel,
    currentPricing,
    periods,
    sessions: {
      total: aggregate.sessionsTotal,
      readable: aggregate.sessionsReadable,
      failed: aggregate.sessionsFailed,
    },
  }
}

/**
 * Mount the host half. The route uses the web server's default authenticated
 * policy; the Client fetches it from the same origin.
 */
export function apply(ctx, config = {}) {
  const currency = typeof config?.currency === 'string' && config.currency.trim() !== ''
    ? config.currency
    : '¥'
  const prices = normalizePrices(config?.prices)
  const timeZone = resolveTimeZone(config?.timezone)
  const schedule = normalizeSchedule(config?.peakSchedule)

  function currentDefaultModel() {
    try {
      const service = ctx.get('agentDefaultModel')
      const selection = service?.currentSelection?.()
      if (selection
        && typeof selection.provider === 'string' && selection.provider !== ''
        && typeof selection.model === 'string' && selection.model !== '') {
        return { provider: selection.provider, model: selection.model }
      }
    } catch {
      // The default-model service is optional; the editor can still use session routes.
    }
    return undefined
  }

  let cache
  let cacheAt = 0
  let inflight

  async function getAggregate(force = false) {
    const now = Date.now()
    if (!force && cache !== undefined && now - cacheAt < CACHE_TTL_MS) return cache
    if (inflight === undefined) {
      inflight = buildAggregate(ctx, schedule, timeZone)
        .then((value) => {
          cache = value
          cacheAt = Date.now()
          return value
        })
        .finally(() => {
          inflight = undefined
        })
    }
    return inflight
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    resource: async (request) => {
      try {
        const url = new URL(request.url)
        const sessionId = url.searchParams.get('sessionId') || undefined
        const force = url.searchParams.get('refresh') === '1'
        const aggregate = await getAggregate(force)
        const payload = buildResponse(
          aggregate,
          sessionId,
          currency,
          prices,
          schedule,
          timeZone,
          Date.now(),
          currentDefaultModel(),
        )
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        })
      } catch {
        return new Response(JSON.stringify({
          error: 'stats-failed',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        })
      }
    },
  }), 'usage-cost: stats route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SAVE_ROUTE_PATH,
    handler: (req, res) => handleSave(req, res, ctx),
  }), 'usage-cost: price save route')
}
