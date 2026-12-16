import { localDay } from './display.js'

// Compare local wall minutes within one day. A late session never spills
// past midnight, and a repeated clock hour can't replay a finished tour.
export function standupDue(options, now) {
  const daily = options?.daily
  if (typeof daily !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(daily)) return false
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return false
  if (options.lastTour >= localDay(now)) return false
  if (options.weekdays === true && (now.getDay() === 0 || now.getDay() === 6)) return false
  const [hour, minute] = daily.split(':').map(Number)
  const elapsed = (now.getHours() - hour) * 60 + now.getMinutes() - minute
  return elapsed >= 0 && elapsed < (options.deferStandup === true ? 30 : 1)
}
