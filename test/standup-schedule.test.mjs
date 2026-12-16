import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localDay } from '../public/display.js'
import { standupDue } from '../public/standup-schedule.js'

// Local constructors keep the same wall times in every test timezone.
const friday = (hour, minute, second = 0) => new Date(2026, 11, 18, hour, minute, second)

test('standups require a configured clock time and a valid local date', () => {
  for (const daily of [undefined, null, '', ['09:00'], '9:00', '24:00', '09:60', '09:00:00'])
    assert.equal(standupDue({ daily }, friday(9, 0)), false)
  assert.equal(standupDue(null, friday(9, 0)), false)
  assert.equal(standupDue({ daily: '09:00' }, new Date(NaN)), false)
  assert.equal(standupDue({ daily: '00:00' }, friday(0, 0)), true)
})

test('existing schedules cover only the selected minute, even on weekends', () => {
  const options = Object.freeze({ daily: '09:00' })
  assert.equal(standupDue(options, friday(8, 59, 59)), false)
  assert.equal(standupDue(options, friday(9, 0, 59)), true)
  assert.equal(standupDue(options, friday(9, 1)), false)
  assert.equal(standupDue(options, new Date(2026, 11, 19, 9)), true)
})

test('deferral lasts 30 local minutes and never catches up after midnight', () => {
  const options = { daily: '08:45', deferStandup: true }
  assert.equal(standupDue(options, friday(8, 44, 59)), false)
  assert.equal(standupDue(options, friday(8, 45)), true)
  assert.equal(standupDue(options, friday(9, 14, 59)), true)
  assert.equal(standupDue(options, friday(9, 15)), false)
  assert.equal(standupDue({ ...options, deferStandup: 'true' }, friday(9, 14)), false)
  assert.equal(standupDue({ ...options, daily: '23:55' }, friday(0, 5)), false)
})

test('weekdays and previous starts constrain the entire window, including clock rollback', () => {
  const options = { daily: '09:00', weekdays: true, deferStandup: true }
  const started = { ...options, lastTour: localDay(friday(9, 20)) }
  assert.equal(standupDue(options, friday(9, 20)), true)
  assert.equal(standupDue(started, friday(9, 10)), false)
  assert.equal(standupDue(started, new Date(2026, 11, 17, 9)), false)
  assert.equal(standupDue(started, new Date(2026, 11, 19, 9)), false)
  assert.equal(standupDue(started, new Date(2026, 11, 20, 9, 1)), false)
  assert.equal(standupDue(started, new Date(2026, 11, 21, 9, 1)), true)
})
