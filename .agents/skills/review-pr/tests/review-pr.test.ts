import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { anchored } from '../scripts/draft.ts'
import { identity } from '../scripts/github.ts'
import { waitFor } from '../scripts/herdr.ts'

const scripts = resolve(import.meta.dirname, '../scripts')
const branch = 'feature/pay%ments'
const repo = {
  name: 'app',
  full_name: 'org/app',
  html_url: 'https://github.com/org/app',
  clone_url: 'https://github.com/org/app.git',
}
const slug = 'gh:org/app/pr/12'

// Run the actual CLI against temporary Git repositories. No live reviews or user worktrees.
function fixture(t: TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'review-pr-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const app = join(root, 'test checkout')
  const target = join(root, 'app-pr-review-feature%2Fpay%25ments')
  mkdirSync(app)
  const env: NodeJS.ProcessEnv = {
    PATH: `${root}:${process.env.PATH}`,
    TMPDIR: root,
    HOME: root,
    HERDR_ENV: '1',
    HERDR_TAB_ID: 'tab',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_ALLOW_PROTOCOL: 'file',
    SLUG: slug,
    TARGET: target,
    DEFAULT_BRANCH: 'main',
  }
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: app,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  git('init', '-b', 'main')
  git('config', 'user.email', 'test@example.org')
  git('config', 'user.name', 'Test')
  git('commit', '--allow-empty', '-m', 'base')
  const base = git('rev-parse', 'HEAD')
  git('switch', '-c', branch)
  mkdirSync(join(app, 'only'))
  writeFileSync(join(app, 'only/file'), 'change\n')
  git('add', 'only')
  git('commit', '-m', 'change')
  const sha = git('rev-parse', 'HEAD')
  git('remote', 'add', 'origin', 'git@github.com:org/app.git')
  git('config', `branch.${branch}.remote`, 'origin')
  git('config', `branch.${branch}.merge`, `refs/heads/${branch}`)
  const pr = {
    number: 12,
    html_url: `${repo.html_url}/pull/12`,
    state: 'open',
    head: { ref: branch, sha, repo },
    base: { ref: 'main', sha: base, repo },
  }
  env.PRS = JSON.stringify([[pr]])
  const stub = (name: string, content: string) =>
    writeFileSync(join(root, name), `#!/bin/sh\nset -eu\n${content}\n`, { mode: 0o755 })
  stub('pi', 'exit 1')
  stub(
    'gh',
    `case "$1 $2" in
    'auth status') ;;
    'repo view') printf '{"nameWithOwner":"org/app","url":"https://github.com/org/app","defaultBranchRef":{"name":"%s"}}' "$DEFAULT_BRANCH" ;;
    'api --hostname') echo "$PRS" ;;
    'pr diff') printf '%s' "$DIFF" ;;
    'pr view') echo "$VIEW" ;;
    *) exit 2 ;;
  esac`
  )
  stub(
    'tuicr',
    `case "$2" in
    list) if test -f "$HOME/active"; then printf '[{"slug":"%s","active":true,"kind":"pr"}]' "$SLUG"; else echo '[]'; fi ;;
    add) cat > "$HOME/input"; echo "$RECEIPT" ;;
    comments) echo "[$RECEIPT]" ;;
    *) exit 2 ;;
  esac`
  )
  stub(
    'herdr',
    `case "$1 $2" in
    'workspace list') body='"workspaces":[]' ;;
    'worktree open') body='"workspace":{"workspace_id":"w"},"already_open":false,"root_pane":{"pane_id":"left"},"tab":{"tab_id":"tab"}' ;;
    'pane split') test "$4" = left; body='"pane":{"pane_id":"right"}' ;;
    'pane process-info')
      if test "$4" = right && test -f "$HOME/active"; then
        body='"process_info":{"foreground_processes":[{"name":"tuicr"}]}'
      else
        body='"process_info":{"shell_pid":1,"foreground_process_group_id":1,"foreground_processes":[{"pid":1,"cwd":"'"$TARGET"'"}]}'
      fi ;;
    'pane rename') echo "$4" > "$HOME/label"; body='' ;;
    'pane run') test "$3" = right; touch "$HOME/active"; exit 0 ;;
    'agent start') test "$5" = pi; test "$7" = left; echo "$3" > "$HOME/name"; body='' ;;
    'agent prompt') test "$3" = left; echo "$4" > "$HOME/prompt"; body='' ;;
    'agent list') body='"agents":[{"agent":"pi","name":"'"$(cat "$HOME/name")"'","cwd":"'"$TARGET"'","tab_id":"tab","workspace_id":"w"}]' ;;
    'pane list') body='"panes":[{"pane_id":"right","tab_id":"tab","label":"'"$(cat "$HOME/label")"'"}]' ;;
    'pane get') body='"pane":{"tab_id":"tab","label":"'"$(cat "$HOME/label")"'"}' ;;
    'tab focus') test "$3" = tab; touch "$HOME/focused"; body='' ;;
    *) exit 2 ;;
  esac
  printf '{"result":{%s}}' "$body"`
  )
  const launch = (args: string[] = [], cwd = app) =>
    spawnSync(process.execPath, [join(scripts, 'review-pr.ts'), ...args], {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 15_000,
    })
  const draft = (data: object) =>
    spawnSync(process.execPath, [join(scripts, 'draft.ts'), slug, 'right', sha, base], {
      cwd: app,
      env,
      encoding: 'utf8',
      input: JSON.stringify(data),
    })
  const read = (file: string) => readFileSync(join(root, file), 'utf8').trim()
  return { app, root, target, git, launch, draft, read, env, pr, sha, base, stub }
}

test('transfer from PR-only subdirectory, pin local head, then refocus without pulling', (t) => {
  const { git, launch, app, env, pr, target, read, root, sha, base } = fixture(t)
  pr.head.sha = 'a'.repeat(40)
  env.PRS = JSON.stringify([[pr]])
  const result = launch([], join(app, 'only'))
  assert.equal(result.status, 0, result.stderr)
  assert.equal(git('branch', '--show-current'), 'main')
  assert.equal(git('-C', target, 'branch', '--show-current'), branch)
  assert.equal(git('-C', target, 'rev-parse', 'HEAD'), sha)
  assert.equal(git('config', `branch.${branch}.remote`), 'origin')
  assert.match(read('name'), /^[a-z][a-z0-9_-]{0,31}$/)
  assert.equal(read('prompt').split(' ')[0], '/skill:review-pr')
  assert.deepEqual(JSON.parse(read('prompt').slice('/skill:review-pr '.length)), {
    slug,
    repo: 'org/app',
    number: 12,
    url: pr.html_url,
    localHead: sha,
    base,
    githubHead: pr.head.sha,
    rightPane: 'right',
    worktree: target,
  })
  assert.equal(launch(['--branch', branch, '--pull']).status, 0)
  assert.ok(existsSync(join(root, 'focused')))
})

test('reuse a linked checkout without switching or cleaning an unrelated primary', (t) => {
  const { git, launch, env, app, root, target } = fixture(t)
  git('switch', 'main')
  env.TARGET = join(root, 'already here')
  git('worktree', 'add', env.TARGET, branch)
  writeFileSync(join(app, 'dirty'), 'keep')
  writeFileSync(join(env.TARGET, 'dirty'), 'keep')
  assert.match(launch(['--branch', branch]).stderr, /dirty checkout/)
  rmSync(join(env.TARGET, 'dirty'))
  const result = launch(['--branch', branch])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(git('branch', '--show-current'), 'main')
  assert.ok(!existsSync(target))
})

test('select a branch checked out nowhere', (t) => {
  const { git, launch, target } = fixture(t)
  git('switch', 'main')
  assert.equal(launch(['--branch', branch]).status, 0)
  assert.equal(git('-C', target, 'branch', '--show-current'), branch)
})

test('stop before switching on dirty, operation, collision or unavailable default', (t) => {
  const { git, launch, env, app, target, root } = fixture(t)
  for (const path of [join(app, 'dirty'), join(app, '.git/MERGE_HEAD'), target]) {
    writeFileSync(path, 'keep')
    assert.match(launch().stderr, /dirty checkout|already exists/)
    rmSync(path)
  }
  env.DEFAULT_BRANCH = 'missing'
  assert.match(launch().stderr, /unavailable/)
  env.DEFAULT_BRANCH = 'main'
  git('worktree', 'add', join(root, 'occupied'), 'main')
  assert.match(launch().stderr, /unavailable/)
  assert.equal(git('branch', '--show-current'), branch)
})

test('failed creation restores the original checkout and commit', (t) => {
  const { git, launch, app, sha, stub } = fixture(t)
  stub(
    'git',
    `if test "$1" = -C && test "$3" = worktree && test "$4" = add; then exit 2; fi
    PATH=\${PATH#*:}; exec git "$@"`
  )
  assert.match(launch([], join(app, 'only')).stderr, /Restored/)
  assert.equal(git('branch', '--show-current'), branch)
  assert.equal(git('rev-parse', 'HEAD'), sha)
})

test('identify renamed fork branch and numbered PR tracking', (t) => {
  const { git, env, launch, pr } = fixture(t)
  const fork = {
    ...pr,
    head: {
      repo: { html_url: 'https://github.com/dev/app' },
      ref: 'remote-topic',
      sha: 'b'.repeat(40),
    },
  }
  git('remote', 'add', 'fork', 'git@github.com:dev/app.git')
  git('config', `branch.${branch}.remote`, 'fork')
  git('config', `branch.${branch}.merge`, 'refs/heads/remote-topic')
  env.PRS = JSON.stringify([[pr], [fork]])
  assert.equal(launch().status, 0)
  git('config', `branch.${branch}.remote`, 'origin')
  git('config', `branch.${branch}.merge`, 'refs/pull/12/head')
  env.PRS = JSON.stringify(fork)
  assert.equal(launch(['--branch', branch]).status, 0)
  assert.equal(identity('git@github.com:/Dev/App.GIT'), 'github.com/dev/app')
})

test('guard outside Herdr, missing tools, no or ambiguous PR, empty diff and unknown active session', (t) => {
  const { env, root, launch, git, pr } = fixture(t)
  env.HERDR_ENV = '0'
  assert.equal(launch().stderr.trim(), 'run this inside Herdr')
  env.HERDR_ENV = '1'
  const path = env.PATH
  env.PATH = root
  assert.match(launch().stderr, /Missing command: git/)
  env.PATH = path
  for (const pages of [[[]], [[pr], [pr]]]) {
    env.PRS = JSON.stringify(pages)
    assert.match(launch().stderr, /one identifiable open PR/)
  }
  env.PRS = JSON.stringify([[{ ...pr, base: pr.head }]])
  assert.match(launch().stderr, /No local changes/)
  git('switch', 'main')
  writeFileSync(join(root, 'active'), '')
  assert.match(launch(['--branch', branch]).stderr, /already active/)
  assert.equal(git('worktree', 'list').split('\n').length, 1)
})

test('pull once from a local test remote, refuse divergence', (t) => {
  const { git, launch, root, env, sha, base, stub } = fixture(t)
  const remote = join(root, 'remote.git')
  git('init', '--bare', remote)
  git('remote', 'set-url', 'origin', remote)
  git('push', 'origin', branch)
  git('switch', 'main')
  git('branch', 'behind', base)
  git('branch', '--set-upstream-to', `origin/${branch}`, 'behind')
  stub(
    'git',
    `if test "$1" = ls-remote; then echo git@github.com:org/app.git; exit; fi
    PATH=\${PATH#*:}; exec git "$@"`
  )
  env.TARGET = join(root, 'app-pr-review-behind')
  const args = ['--branch', 'behind', '--pull']
  const result = launch(args)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(git('rev-parse', 'behind'), sha)
  rmSync(join(root, 'active'))
  git('switch', branch)
  git('mv', 'only/file', 'moved')
  git('commit', '-m', 'remove original subdirectory')
  git('push', 'origin', branch)
  const update = launch(['--pull'], join(env.TARGET, 'only'))
  assert.equal(update.status, 0, update.stderr)
  assert.ok(!existsSync(join(env.TARGET, 'only')))
  rmSync(join(root, 'active'))
  git('-C', env.TARGET, 'commit', '--allow-empty', '-m', 'local')
  const local = git('rev-parse', 'behind')
  git('commit', '--allow-empty', '-m', 'remote')
  git('push', 'origin', branch)
  assert.match(launch(args).stderr, /fast-forward|diverg/i)
  assert.equal(git('rev-parse', 'behind'), local)
})

const diff = `diff --git a/x b/x
--- a/x
+++ b/x
@@ -1,2 +1,3 @@
 before
-old
+new
+last
@@ -8 +9 @@
 more
`

test('exact anchors handle ranges, deleted lines, quoted paths and hunk boundaries', () => {
  for (const [side, line, lines, valid] of [
    ['new', 1, ['before', 'new'], true],
    ['new', 2, ['new', 'last'], true],
    ['old', 2, ['old'], true],
    ['old', 1, ['before'], false],
    ['new', 3, ['last', 'more'], false],
    ['new', 2, ['old'], false],
    ['new', 9, ['more'], true],
  ] as const)
    assert.equal(anchored(diff, { file: 'x', side, line, lines: [...lines] }), valid)
  assert.ok(
    anchored(diff.replace('+++ b/x', '+++ "b/\\303\\251"'), {
      file: 'é',
      side: 'new',
      line: 2,
      lines: ['new'],
    })
  )
})

test('no draft on bad anchors, remote push, or pane mismatch; verify successful receipt', (t) => {
  const { launch, draft, env, sha, base, root, read } = fixture(t)
  assert.equal(launch().status, 0)
  env.DIFF = diff
  const data = { file: 'x', side: 'new', line: 2, lines: ['new'], content: 'note' }
  const shifted = { ...data, line: 4 }
  env.VIEW = JSON.stringify({ state: 'OPEN', headRefOid: 'other' })
  assert.match(draft(shifted).stderr, /revision changed/)
  env.VIEW = JSON.stringify({ state: 'OPEN', headRefOid: sha, baseRefOid: base })
  assert.match(draft(shifted).stderr, /Invalid anchor/)
  env.HERDR_TAB_ID = 'other'
  assert.match(draft(shifted).stderr, /Cannot verify/)
  assert.ok(!existsSync(join(root, 'input')))
  env.HERDR_TAB_ID = 'tab'
  env.RECEIPT = JSON.stringify({
    id: 'id',
    path: 'x',
    start_line: 2,
    end_line: 2,
    side: 'new',
    author: 'review-pr',
    lifecycle_state: 'local_draft',
    content: 'note',
  })
  const result = draft(data)
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(read('input')), {
    file: 'x',
    line: 2,
    side: 'new',
    content: 'note',
    username: 'review-pr',
  })
})

test('general draft readback accepts omitted anchors but rejects human edits without rewriting', (t) => {
  const { launch, draft, env, sha, base, read } = fixture(t)
  assert.equal(launch().status, 0)
  env.VIEW = JSON.stringify({ state: 'OPEN', headRefOid: sha, baseRefOid: base })
  env.RECEIPT = JSON.stringify({
    id: 'summary',
    author: 'review-pr',
    lifecycle_state: 'local_draft',
    content: 'summary',
  })
  assert.equal(draft({ content: 'summary' }).status, 0)
  assert.deepEqual(JSON.parse(read('input')), {
    content: 'summary',
    username: 'review-pr',
  })
  assert.match(draft({ content: 'different' }).stderr, /changed or missing/)
})

test('ignore active sessions with the same number in another repository and stop on startup failure', (t) => {
  const { launch, stub, root, git } = fixture(t)
  stub('tuicr', `echo '[{"slug":"gh:other/app/pr/12","active":true,"kind":"pr"}]'`)
  stub('herdr', `echo 'workspace unavailable' >&2; exit 1`)
  assert.match(launch().stderr, /herdr workspace: workspace unavailable/)
  assert.equal(git('worktree', 'list').split('\n').length, 2)
  assert.ok(!existsSync(join(root, 'prompt')))
})

test('session startup has a deadline', async () => {
  await assert.rejects(
    waitFor(() => false, 'timeout', 0),
    /timeout/
  )
})
