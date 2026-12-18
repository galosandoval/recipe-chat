/** @jest-environment node */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildStrategy } from 'release-please/build/src/factory.js'
import { Version } from 'release-please/build/src/version.js'
import { TagName } from 'release-please/build/src/util/tag-name.js'
import { parseConventionalCommits } from 'release-please/build/src/commit.js'
import config from '../../release-please-config.json' with { type: 'json' }
import { validateTitle } from './title.mjs'

for (const [from, message, to] of [
  ['1.0.10', 'chore: launch\n\nRelease-As: 2.0.0', '2.0.0'],
  ['2.0.0', 'fix: search', '2.0.1'],
  ['2.0.1', 'feat: search', '2.1.0'],
  ['2.1.0', 'feat!: change search', '3.0.0']
]) {
  test('dry run ' + from + ' → ' + to, async () => {
    const content = JSON.stringify({ name: 'recipe-chat', version: from })
    const github = {
      repository: { owner: 'owner', repo: 'repo', defaultBranch: 'main' },
      getFileContentsOnBranch: async () => ({ parsedContent: content })
    }
    const strategy = await buildStrategy({
      github,
      releaseType: config.packages['.']['release-type'],
      includeComponentInTag: config.packages['.']['include-component-in-tag']
    })
    const commits = parseConventionalCommits([
      { message, sha: 'abc', files: ['src/search.js'] }
    ])
    const pr = await strategy.buildReleasePullRequest(commits, {
      tag: new TagName(Version.parse(from)),
      sha: 'base'
    })
    validateTitle(pr.title.toString())
    const update = (path) =>
      pr.updates.find((file) => file.path === path).updater
    assert.equal(
      JSON.parse(update('package.json').updateContent(content)).version,
      to
    )
    assert.ok(update('CHANGELOG.md').updateContent('').includes(to))
  })
}
