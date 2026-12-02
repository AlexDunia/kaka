import assert from 'node:assert/strict'
import { bookingHeader } from '../src/components/event-workspace/bookingNavigation.js'

assert.equal(bookingHeader('attendees'), null)
assert.equal(bookingHeader('checkin'), null)
assert.deepEqual(bookingHeader('purchase').destination, { view: 'attendees' })
assert.equal(bookingHeader('purchase', {}, true).title, 'Registration details')
assert.deepEqual(
  bookingHeader('purchase', { order: 'BOOK1', returnDiscount: 'SAVE10' }).destination,
  {
    view: 'share',
    tab: 'discounts',
    screen: 'discount',
    code: 'SAVE10',
  },
)
const history = bookingHeader('checkin', {
  history: '42',
  order: 'BOOK1',
  returnDiscount: 'SAVE10',
})
assert.equal(history.title, 'Guest visits')
assert.deepEqual(history.destination, {
  view: 'purchase',
  returnDiscount: 'SAVE10',
  order: 'BOOK1',
  guest: '42',
})
assert.deepEqual(bookingHeader('purchase', history.destination).destination, {
  view: 'share',
  tab: 'discounts',
  screen: 'discount',
  code: 'SAVE10',
})
const doorHistory = bookingHeader('checkin', {
  history: '42',
  order: 'BOOK1',
  doorGuest: '42',
  returnEntrance: '3',
})
assert.deepEqual(doorHistory.destination, {
  view: 'checkin',
  returnEntrance: '3',
  doorGuest: '42',
  guest: '42',
  order: 'BOOK1',
})
assert.deepEqual(bookingHeader('checkin', doorHistory.destination).destination, {
  view: 'checkin',
  entrance: '3',
})
assert.deepEqual(bookingHeader('checkin', { history: '42' }).destination, { view: 'attendees' })
console.log('PASS: booking, registration, discount, guest history and door return navigation')
