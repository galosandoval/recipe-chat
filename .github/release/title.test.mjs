/** @jest-environment node */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateTitle } from './title.mjs'

test('require conventional squash titles including a description', () => {
  for (const title of [
    'add search',
    'feat:',
    'fix:   ',
    'foo: bar',
    'feat(): search',
    'feat: x\ny'
  ]) {
    assert.throws(() => validateTitle(title))
  }
  for (const title of [
    'feat(chat)!: change search',
    'fix: search',
    'chore(main): release 2.0.0'
  ]) {
    validateTitle(title)
  }
})
