import { pathToFileURL } from 'node:url'

export function validateTitle(title) {
  const conventional =
    /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([\w./-]+\))?!?: \S.*$/
  if (!conventional.test(title))
    throw new Error(
      'Expected a Conventional Commit title like feat(chat): add search'
    )
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  validateTitle(process.env.PR_TITLE ?? '')
