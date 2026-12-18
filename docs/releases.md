# Stable releases

Vercel reported [Production deployment 8623247245](https://github.com/galosandoval/recipe-chat/deployments/activity_log?environment=Production) successful on 2026-12-17. Its [package.json](https://github.com/galosandoval/recipe-chat/blob/54991218e236430d7aa777549ed9eb4d3ecadada/package.json) reports 1.0.10. Keep this historical baseline even as main advances.

## One-time activation after approval

1. Recheck the deployment SHA and latest status with `gh api repos/galosandoval/recipe-chat/deployments/8623247245` and the same endpoint with `/statuses` appended. Verify the package at that SHA. Stop on mismatch. Create the baseline only once with `git push origin 54991218e236430d7aa777549ed9eb4d3ecadada:refs/tags/v1.0.10`. Never force a tag.
2. Allow squash merges only, default to PR title, require **Conventional title** and a review on main. Preserve the validated title when merging. Use `fix: correct portions`, `feat(chat): save recipes` or `feat!: change recipe format`.
3. Set Actions secret `RELEASE_TOKEN` to a repository-scoped bot token with contents, pull requests and issues read/write so bot PRs trigger checks. Set repository variable `RELEASES_ENABLED=true`. Run Stable release on main or wait for a push.

## Release review

Keep unfinished features behind flags. Deployments and migrations continue independently on main. Review the generated package version, manifest and changelog together. Leave the PR open until ready.

For the V2 launch, squash a reviewed PR with a blank line and `Release-As: 2.0.0` footer in the commit body. Confirm the release PR proposes exactly 2.0.0. Set `ALLOW_V2=true` before merging that PR, then clear it after publication. Subsequent fixes, features and breaking changes increment patch, minor and major automatically.

Merging the release PR publishes its merge SHA. Retry Stable release on main after interruptions. A matching tag can resume publication. A conflicting tag stops the job and requires investigation. Never move it.

Run offline checks with `npm ci --prefix .github/release --ignore-scripts` then `node --test .github/release/*.test.mjs`. These exercise Release Please without repository writes.
