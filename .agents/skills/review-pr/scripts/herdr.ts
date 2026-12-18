import { createHash, randomBytes } from 'node:crypto'
import { basename } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { canonical, json, quote, run } from './commands.ts'

type Workspace = { workspace_id: string; worktree?: { checkout_path?: string } }
type Pane = { pane_id: string; tab_id: string; label?: string }
type Agent = {
  agent: string
  name?: string
  cwd?: string
  workspace_id: string
  tab_id: string
}
type ProcessInfo = {
  shell_pid?: number
  foreground_process_group_id?: number
  foreground_processes?: { pid: number; name: string; argv0?: string; cwd?: string }[]
}
type Session = { slug: string; kind: string; active: boolean }

function herdr<T>(...args: string[]): T {
  return json<{ result: T }>('herdr', args).result
}

function prefix(slug: string) {
  const hash = createHash('sha256')
    .update(slug.toLowerCase())
    .digest('hex')
    .slice(0, 12)
  return `review-${hash}-`
}

export function active(repo: string, slug: string) {
  const sessions = json<Session[]>('tuicr', ['review', 'list', '--repo', repo], {
    timeout: 5000,
  })
  const matches = sessions.filter(
    (s) => s.kind === 'pr' && s.active && s.slug.toLowerCase() === slug.toLowerCase()
  )
  if (matches.length > 1) throw new Error(`Multiple active sessions for ${slug}.`)
  return matches[0]?.slug
}

function processes(pane: string) {
  return herdr<{ process_info: ProcessInfo }>('pane', 'process-info', '--pane', pane)
    .process_info
}

function runningTuicr(pane: string) {
  return processes(pane).foreground_processes?.some(
    (p) => p.name === 'tuicr' || basename(p.argv0 ?? '') === 'tuicr'
  )
}

export function verifySession(repo: string, slug: string, right: string) {
  const { pane } = herdr<{ pane: Pane }>('pane', 'get', right)
  if (
    !process.env.HERDR_TAB_ID ||
    pane.tab_id !== process.env.HERDR_TAB_ID ||
    pane.label !== prefix(slug) + 'tuicr' ||
    !runningTuicr(right) ||
    active(repo, slug) !== slug
  ) {
    throw new Error('Cannot verify the live tuicr session. Keep this finding in Pi.')
  }
}

function panes(workspace: string) {
  return herdr<{ panes: Pane[] }>('pane', 'list', '--workspace', workspace).panes
}

export function refocus(current: string | undefined, slug: string) {
  if (current) {
    const { agents } = herdr<{ agents: Agent[] }>('agent', 'list')
    for (const agent of agents) {
      if (
        agent.agent !== 'pi' ||
        !agent.name?.startsWith(prefix(slug)) ||
        !agent.cwd ||
        canonical(agent.cwd) !== current
      )
        continue
      const pair = panes(agent.workspace_id).find(
        (p) => p.tab_id === agent.tab_id && p.label === prefix(slug) + 'tuicr'
      )
      if (pair && runningTuicr(pair.pane_id)) {
        run('herdr', ['tab', 'focus', agent.tab_id])
        return
      }
    }
  }
  throw new Error(
    `${slug} is already active. Cannot verify its Pi/tuicr tab. Use the existing session.`
  )
}

export async function waitFor<T>(check: () => T, message: string, timeout: number) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = check()
    if (value) return value
    await sleep(250)
  }
  throw new Error(message)
}

function shellReady(pane: string, path: string) {
  const info = processes(pane)
  return (
    info.shell_pid &&
    info.shell_pid === info.foreground_process_group_id &&
    info.foreground_processes?.some(
      (p) => p.pid === info.shell_pid && p.cwd && canonical(p.cwd) === path
    )
  )
}

type Tab = { tab: { tab_id: string }; root_pane?: Pane }
function reviewTab(primary: string, path: string) {
  const { workspaces } = herdr<{ workspaces: Workspace[] }>('workspace', 'list')
  const matches = workspaces.filter(
    (w) => w.worktree?.checkout_path && canonical(w.worktree.checkout_path) === path
  )
  if (matches.length > 1) throw new Error(`Multiple Herdr workspaces for ${path}`)
  let workspace = matches[0]
  if (!workspace) {
    const opened = herdr<Tab & { workspace: Workspace; already_open: boolean }>(
      'worktree',
      'open',
      '--cwd',
      primary,
      '--path',
      path,
      '--label',
      basename(path),
      '--focus'
    )
    if (!opened.already_open) return { workspace: opened.workspace, created: opened }
    workspace = opened.workspace
  }
  const created = herdr<Tab>(
    'tab',
    'create',
    '--workspace',
    workspace.workspace_id,
    '--cwd',
    path,
    '--focus'
  )
  return { workspace, created }
}

export async function layout(primary: string, path: string) {
  const { workspace, created } = reviewTab(primary, path)
  let left = created.root_pane?.pane_id
  if (!left) {
    const candidates = panes(workspace.workspace_id).filter(
      (p) => p.tab_id === created.tab.tab_id
    )
    if (candidates.length !== 1)
      throw new Error(`Cannot identify the new shell in tab ${created.tab.tab_id}.`)
    left = candidates[0].pane_id
  }
  await waitFor(
    () => shellReady(left, path),
    `No free shell in ${left} at ${path}.`,
    10_000
  )
  const { pane } = herdr<{ pane: Pane }>(
    'pane',
    'split',
    '--pane',
    left,
    '--direction',
    'right',
    '--cwd',
    path,
    '--no-focus'
  )
  const right = pane.pane_id
  await waitFor(
    () => shellReady(right, path),
    `No free shell in ${right} at ${path}.`,
    10_000
  )
  return { left, right }
}

type Request = {
  repo: string
  url: string
  number: number
  slug: string
  worktree: string
  base: string
  localHead: string
  githubHead: string
}

export async function openReview(primary: string, request: Request) {
  const { worktree, repo, url, slug } = request
  const { left, right } = await layout(primary, worktree)
  const name = prefix(slug)
  run('herdr', ['pane', 'rename', right, name + 'tuicr'])
  // pane run can succeed with empty stdout. Only parse structured queries as JSON.
  run('herdr', ['pane', 'run', right, `tuicr pr ${quote(url)}`])
  let bound
  try {
    bound = await waitFor(
      () => runningTuicr(right) && active(repo, slug),
      `tuicr did not open ${slug}.`,
      25_000
    )
  } catch (error) {
    const detail = shellReady(right, worktree)
      ? run('herdr', [
          'pane',
          'read',
          right,
          '--source',
          'recent-unwrapped',
          '--lines',
          '8',
        ])
      : ''
    throw new Error(`${error} Inspect pane ${right}.\n${detail}`)
  }
  run('herdr', [
    'agent',
    'start',
    name + randomBytes(4).toString('hex'),
    '--kind',
    'pi',
    '--pane',
    left,
  ])
  const prompt = JSON.stringify({ ...request, rightPane: right, slug: bound })
  run('herdr', ['agent', 'prompt', left, `/skill:review-pr ${prompt}`])
}
