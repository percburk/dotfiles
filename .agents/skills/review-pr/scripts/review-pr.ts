#!/usr/bin/env node
import { mkdirSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { requireHerdr, requireTools, run } from './commands.ts'
import { resolveBase, resolvePR } from './github.ts'
import { active, openReview, refocus } from './herdr.ts'
import { prepareReview, selectBranch } from './worktree.ts'

async function launch(branch: string | undefined, pull: boolean) {
  const selection = selectBranch(branch)
  const pr = resolvePR(selection.branch, selection.sha)
  const { repo, slug, number, url } = pr
  if (active(repo, slug)) return refocus(selection.current, slug)
  if (pull && !pr.canPull)
    throw new Error(
      'Cannot verify that the upstream tracks this PR. Run without --pull.'
    )

  const base = resolveBase(pr)
  const { worktree, localHead } = prepareReview(selection, pr, base, pull)
  await openReview(selection.primary, {
    repo,
    slug,
    number,
    url,
    base,
    worktree,
    localHead,
    githubHead: pr.head.sha,
  })
  console.log(`Reviewing ${url} at ${localHead.slice(0, 12)} in ${worktree}`)
}

async function main() {
  const { values } = parseArgs({
    options: {
      branch: { type: 'string' },
      pull: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) {
    console.log(`Usage: review-pr [--branch <local-branch>] [--pull]
Open a PR in Herdr with Pi and tuicr. Defaults to the current local branch.
--pull  Fast-forward from the verified PR upstream once during setup.`)
    return
  }
  requireHerdr()
  requireTools('git', 'gh', 'herdr', 'pi', 'tuicr')
  run('gh', ['auth', 'status', '--active'])

  // Serialize setup across the terminal and LazyGit, including the wait for tuicr.
  const lock = join(tmpdir(), `review-pr-${process.getuid!()}.lock`)
  try {
    mkdirSync(lock, { mode: 0o700 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    throw new Error(
      `Another launch is in progress. If none is running, remove the empty directory ${lock}.`
    )
  }
  const release = () => rmdirSync(lock)
  process.once('exit', release)
  process.once('SIGINT', () => process.exit(130))
  process.once('SIGTERM', () => process.exit(143))
  try {
    await launch(values.branch, values.pull)
  } finally {
    process.off('exit', release)
    release()
  }
}

main().catch((error) => {
  console.error(
    error.message === 'run this inside Herdr'
      ? error.message
      : `review-pr: ${error.message}`
  )
  process.exitCode = 1
})
