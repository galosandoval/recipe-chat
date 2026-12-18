export async function publish(github, candidate, state) {
  const { version, manifest, tagSha, published, allowV2 } = state
  const tag = candidate.tag.toString()
  if (
    !/^v\d+\.\d+\.\d+$/.test(tag) ||
    tag !== 'v' + version ||
    version !== manifest
  ) {
    throw new Error('Stable tag, package and release manifest must match')
  }
  if (
    state.previous.startsWith('1.') &&
    !version.startsWith('1.') &&
    (version !== '2.0.0' || !allowV2)
  )
    throw new Error('Approve v2.0.0 before publishing')
  if (tagSha && tagSha !== candidate.sha)
    throw new Error('Tag points to another commit')
  if (!tagSha) state.createTag()
  if (!published) await github.createRelease(candidate)
  const number = candidate.pullRequest.number
  await github.addIssueLabels(['autorelease: tagged'], number)
  await github.removeIssueLabels(['autorelease: pending'], number)
}
