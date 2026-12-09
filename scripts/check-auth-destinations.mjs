import assert from 'node:assert/strict'
import {
  safeAuthDestination,
  rememberAuthDestination,
  takeAuthDestination,
} from '../src/utils/authDestination.js'

const values = new Map()
globalThis.sessionStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
}
for (const path of [
  '//evil.test',
  '/\\evil.test',
  '/%2f%2fevil.test',
  '/login',
  '/AUTH/google',
  '/checkout%0Aevil',
  '/%ZZ',
  'https://evil.test',
]) {
  assert.equal(safeAuthDestination(path), null, path)
}
for (const path of ['/checkout?resume=1', '/events/music#tickets']) {
  rememberAuthDestination(path)
  assert.equal(takeAuthDestination(), path)
  assert.equal(takeAuthDestination(), null)
}
globalThis.sessionStorage = {
  getItem() {
    throw new Error('Storage blocked')
  },
  setItem() {
    throw new Error('Storage blocked')
  },
  removeItem() {
    throw new Error('Storage blocked')
  },
}
rememberAuthDestination('/checkout?resume=1')
assert.equal(takeAuthDestination(), '/checkout?resume=1')
assert.equal(takeAuthDestination(), null)
globalThis.sessionStorage = {
  getItem: () => '/events/old',
  setItem() {
    throw new Error('Quota exceeded')
  },
  removeItem() {
    throw new Error('Storage blocked')
  },
}
rememberAuthDestination('/checkout?resume=new')
assert.equal(takeAuthDestination(), '/checkout?resume=new')
rememberAuthDestination('//evil.test')
assert.equal(takeAuthDestination(), null)
console.log('PASS: safe destinations, consumption, auth loops and blocked storage recovery')
