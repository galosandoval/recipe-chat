import { execFileSync } from 'node:child_process'
import { GitHub, Manifest } from 'release-please'
import config from '../../release-please-config.json' with { type: 'json' }
import { publish } from './publish.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const at = (sha, path) => JSON.parse(git('show', sha + ':' + path))
const baseline = config['bootstrap-sha']
if (
  git('rev-parse', 'refs/tags/v1.0.10^{commit}') !== baseline ||
  at(baseline, 'package.json').version !== '1.0.10'
) {
  throw new Error('Expected the verified production v1.0.10 tag')
}

const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/')
const github = await GitHub.create({ owner, repo, token: process.env.GH_TOKEN })
const manifest = await Manifest.fromManifest(github, 'main')
for (const candidate of await manifest.buildReleases()) {
  const { sha, tag } = candidate
  const ref = 'refs/tags/' + tag
  const tagSha =
    git('tag', '--list', tag.toString()) && git('rev-parse', ref + '^{commit}')
  let published = false
  if (tagSha) {
    for await (const release of github.releaseIterator()) {
      if (release.tagName === tag.toString() && !release.draft) {
        published = true
        break
      }
    }
  }
  await publish(github, candidate, {
    previous: at(sha + '^1', '.release-please-manifest.json')['.'],
    version: at(sha, 'package.json').version,
    manifest: at(sha, '.release-please-manifest.json')['.'],
    tagSha,
    published,
    allowV2: process.env.ALLOW_V2 === 'true',
    createTag: () =>
      execFileSync('gh', [
        'api',
        'repos/{owner}/{repo}/git/refs',
        '-f',
        'ref=' + ref,
        '-f',
        'sha=' + sha
      ])
  })
}
await manifest.createPullRequests()
