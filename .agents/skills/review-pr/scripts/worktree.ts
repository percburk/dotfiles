import { existsSync, lstatSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { canonical, quote, run } from './commands.ts'
import type { Review } from './github.ts'

function git(...args: string[]) {
  return run('git', args)
}

function worktrees() {
  return git('worktree', 'list', '--porcelain', '-z')
    .split('\0\0')
    .filter(Boolean)
    .map((record) => {
      const [path, ...fields] = record.split('\0')
      if (!path.startsWith('worktree ') || fields.includes('bare'))
        throw new Error('Expected a Git worktree.')
      return {
        path: canonical(path.slice('worktree '.length)),
        ref: fields
          .find((field) => field.startsWith('branch '))
          ?.slice('branch '.length),
      }
    })
}

export function selectBranch(name?: string) {
  const rows = worktrees()
  const branch =
    name ??
    run('git', ['symbolic-ref', '--quiet', 'HEAD'], { allowMissing: true }).replace(
      /^refs\/heads\//,
      ''
    )
  if (!branch || branch.startsWith('-'))
    throw new Error('Select an existing local branch with --branch <name>.')
  const ref = `refs/heads/${branch}`
  const sha = git('show-ref', '--verify', '--hash', ref)
  const paths = rows.filter((row) => row.ref === ref)
  if (paths.length > 1) throw new Error(`Multiple checkouts of ${branch}.`)
  return { rows, primary: rows[0].path, current: paths.at(0)?.path, branch, ref, sha }
}

type Selection = ReturnType<typeof selectBranch>

function requireClean(path: string) {
  const directory = git('-C', path, 'rev-parse', '--absolute-git-dir')
  const markers = [
    'MERGE_HEAD',
    'REVERT_HEAD',
    'CHERRY_PICK_HEAD',
    'BISECT_START',
    'rebase-merge',
    'rebase-apply',
    'sequencer',
    'index.lock',
  ]
  if (
    markers.some((marker) => existsSync(join(directory, marker))) ||
    git(
      '-C',
      path,
      'status',
      '--porcelain',
      '--untracked-files=all',
      '--ignore-submodules=none'
    )
  ) {
    throw new Error(
      `${path}: dirty checkout or Git operation in progress. Finish it first.`
    )
  }
}

function checkCheckout(path: string, ref: string, sha?: string) {
  requireClean(path)
  const head = git('-C', path, 'rev-parse', 'HEAD')
  if (git('-C', path, 'symbolic-ref', 'HEAD') !== ref || (sha && head !== sha)) {
    throw new Error(`Checkout changed in ${path}. Inspect it before retrying.`)
  }
  return head
}

function checkout(path: string, branch: string) {
  git('-C', path, 'checkout', '--no-guess', '--no-overwrite-ignore', branch, '--')
}

function component(value: string) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
  )
}

export function prepare(selection: Selection, pr: Review) {
  const { rows, current, primary, branch, ref, sha } = selection
  if (current) {
    checkCheckout(current, ref, sha)
    if (current !== primary) return current
  }
  const folder = `${component(pr.base.repo.name)}-pr-review-${component(branch)}`
  const target = join(dirname(primary), folder)
  if (Buffer.byteLength(folder) > 255)
    throw new Error(`Review directory name is too long: ${folder}`)
  if (
    lstatSync(target, { throwIfNoEntry: false }) ||
    rows.some((row) => row.path === target)
  ) {
    throw new Error(`Review path already exists or is registered: ${target}`)
  }
  const back = pr.returnBranch
  const backRef = `refs/heads/${back}`
  let backSha: string | undefined
  if (current) {
    backSha = run('git', ['rev-parse', '--verify', '--quiet', backRef], {
      allowMissing: true,
    })
    if (
      !back ||
      back.startsWith('-') ||
      !backSha ||
      rows.some((row) => row.ref === backRef)
    ) {
      throw new Error(
        `Default branch unavailable. Switch ${primary} to a free branch, then run review-pr --branch ${quote(branch)}.`
      )
    }
    // The caller's subdirectory might exist only on the PR branch.
    process.chdir(primary)
    checkout(primary, back)
  }
  try {
    git('-C', primary, 'worktree', 'add', '--', target, branch)
  } catch (error) {
    if (!current) throw error
    try {
      checkCheckout(primary, backRef, backSha)
      if (git('rev-parse', ref) !== sha || worktrees().some((row) => row.ref === ref)) {
        throw new Error('PR branch changed or is already checked out')
      }
      checkout(primary, branch)
    } catch (recovery) {
      throw new Error(
        `${error}\nCould not restore ${primary}: ${recovery}. Inspect ${target} and git worktree list; switch back to ${branch} only when free.`
      )
    }
    throw new Error(`${error}\nRestored ${branch} in ${primary}.`)
  }
  checkCheckout(target, ref, sha)
  return target
}

function checkRange(base: string, head: string) {
  git('merge-base', base, head)
  if (!git('diff', '--name-only', `${base}...${head}`, '--'))
    throw new Error('No local changes against the PR base.')
}

export function prepareReview(
  selection: Selection,
  pr: Review,
  base: string,
  pull: boolean
) {
  if (!pull) checkRange(base, selection.sha)
  const worktree = prepare(selection, pr)
  if (pull) {
    // A fast-forward can remove the subdirectory the launcher started in.
    process.chdir(worktree)
    git('pull', '--ff-only')
  }
  const localHead = checkCheckout(
    worktree,
    selection.ref,
    pull ? undefined : selection.sha
  )
  if (pull) checkRange(base, localHead)
  return { worktree, localHead }
}
