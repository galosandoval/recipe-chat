/** @jest-environment node */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publish } from './publish.mjs'

test('reruns finish interrupted releases and reject conflicting tags', async () => {
  const candidate = { tag: 'v2.0.0', sha: 'abc', pullRequest: { number: 1 } }
  const state = {
    version: '2.0.0',
    manifest: '2.0.0',
    previous: '1.0.10',
    allowV2: true,
    createTag: () => calls.push('tag')
  }
  const calls = []
  const github = {
    createRelease: async () => calls.push('publish'),
    addIssueLabels: async () => calls.push('label'),
    removeIssueLabels: async () => calls.push('done')
  }
  for (const invalid of [
    { tagSha: 'other' },
    { allowV2: false },
    { version: '1.0.10' },
    { manifest: '2.0.1' }
  ]) {
    await assert.rejects(publish(github, candidate, { ...state, ...invalid }))
  }
  await assert.rejects(
    publish(
      github,
      { ...candidate, tag: 'v2.0.1' },
      { ...state, version: '2.0.1', manifest: '2.0.1' }
    ),
    /2.0.0/
  )
  await publish(github, candidate, state)
  assert.deepEqual(calls.splice(0), ['tag', 'publish', 'label', 'done'])
  await publish(github, candidate, { ...state, tagSha: 'abc' })
  await publish(github, candidate, { ...state, tagSha: 'abc', published: true })
  assert.deepEqual(calls, ['publish', 'label', 'done', 'label', 'done'])
})
