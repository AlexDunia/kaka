import {
  addCalendarDays,
  calendarDate,
  dateKey,
  rangeMaximum,
  scheduledDays,
  sameDaySessionError,
  scheduleOverlapError,
  removeScheduleDay,
} from './explicitSchedule'

// Monthly repeats retain the day number and skip months without that day.
export function repeatEventDates(source, frequency, until, maximum) {
  const anchor = calendarDate(source)
  if (!anchor || !calendarDate(until) || !['weekly', 'monthly'].includes(frequency)) return []
  if (until <= source || until > maximum) return []
  const dates = []
  for (let offset = 1; offset <= (frequency === 'weekly' ? 53 : 12); offset++) {
    let date
    if (frequency === 'weekly') date = addCalendarDays(source, offset * 7)
    else {
      const next = new Date(anchor.getFullYear(), anchor.getMonth() + offset, anchor.getDate(), 12)
      if (next.getDate() !== anchor.getDate()) continue
      date = dateKey(next)
    }
    if (date > until || date > maximum) break
    dates.push(date)
  }
  return dates
}
export function scheduleGroups(config) {
  const groups = new Map()
  for (const date of scheduledDays(config)) {
    const repeat = config.days[date].repeat
    const key = repeat ? `${repeat.frequency}:${repeat.anchor}` : date
    if (!groups.has(key)) groups.set(key, { key, frequency: repeat?.frequency, dates: [] })
    groups.get(key).dates.push(date)
  }
  return [...groups.values()]
}
export function extendScheduleRange(config) {
  const dates = Object.keys(config.days).sort()
  if (!dates.length) return
  if (!config.startDate || dates[0] < config.startDate) config.startDate = dates[0]
  const end = addCalendarDays(dates.at(-1), 1)
  if (!config.endDateExclusive || end > config.endDateExclusive) config.endDateExclusive = end
}
export function repeatBatchError(config, dates, sessions, maximum) {
  if (!dates.length) return 'Choose a repeat end date with at least one more event date.'
  for (const date of dates) {
    if (!calendarDate(date) || date > maximum || date < config.startDate)
      return 'Choose dates within your scheduling period.'
    if (config.days[date] || config.drafts[date])
      return `You already have a date or unfinished changes on ${date}. Change the repeat range first.`
    if (!sessions[date]?.length) return `Choose times for ${date}.`
    const error = sameDaySessionError(sessions[date])
    if (error) return `${date}: ${error}`
  }
  const proposed = {
    days: {
      ...config.days,
      ...Object.fromEntries(dates.map((date) => [date, { sessions: sessions[date] }])),
    },
  }
  return scheduleOverlapError(proposed)
}
export function addRepeatedDates(config, sourceDate, frequency, dates, sessions) {
  const source = config.days[sourceDate]
  source.repeat = { anchor: sourceDate, frequency }
  for (const date of dates)
    config.days[date] = {
      ...source,
      sessions: sessions[date].map(({ startTime, endTime }) => ({ startTime, endTime })),
      inheritance: 'independent',
      repeat: { ...source.repeat },
    }
  // Repeated covers reference one upload instead of duplicating megabytes per date.
  if (source.coverImage || source.coverSource) {
    for (const date of dates) {
      delete config.days[date].coverImage
      config.days[date].coverSource = source.coverSource || sourceDate
    }
  }
  extendScheduleRange(config)
}
export const occurrenceCover = (config, date) => {
  const day = config.days[date]
  return day?.coverImage || config.days[day?.coverSource]?.coverImage || ''
}
export function removeOccurrenceDate(config, date) {
  const dependents = Object.keys(config.days)
    .filter((key) => config.days[key].coverSource === date)
    .sort()
  if (dependents.length) {
    const [replacement, ...others] = dependents
    config.days[replacement].coverImage = config.days[date].coverImage
    delete config.days[replacement].coverSource
    for (const key of others) config.days[key].coverSource = replacement
  }
  removeScheduleDay(config, date)
  normalizeScheduleGroups(config)
}
export function normalizeScheduleGroups(config) {
  for (const group of scheduleGroups(config)) {
    if (!group.frequency) continue
    for (const date of group.dates) {
      if (group.dates.length < 2) delete config.days[date].repeat
      else config.days[date].repeat.anchor = group.dates[0]
    }
  }
}
export function schedulingMaximum(today, config) {
  const start = config.startDate && config.startDate < today ? config.startDate : today
  return addCalendarDays(rangeMaximum(start), -1)
}
