import { json, run } from './commands.ts'

type Repo = { name: string; full_name: string; html_url: string; clone_url: string }
type Revision = { sha: string; ref: string }
type PullRequest = {
  number: number
  state: string
  html_url: string
  head: Revision & { repo: Repo | null }
  base: Revision & { repo: Repo }
}

type RepoView = {
  nameWithOwner: string
  url: string
  defaultBranchRef: { name: string } | null
}

// Normalize HTTPS, SSH and scp-style URLs without comparing credentials.
export function identity(url: string) {
  const normalized = url.replace(/^(?:[^/@]+@)?([^/:]+):(?!\/\/)\/*/, 'ssh://$1/')
  if (!URL.canParse(normalized)) return undefined
  const { hostname, pathname } = new URL(normalized)
  return `${hostname}${pathname
    .toLowerCase()
    .replace(/\/$/, '')
    .replace(/\.git$/, '')}`
}

function remoteIdentity(remote: string) {
  return identity(run('git', ['ls-remote', '--get-url', '--', remote]))
}

export function resolvePR(branch: string, sha: string) {
  const repo = json<RepoView>('gh', [
    'repo',
    'view',
    '--json',
    'nameWithOwner,url,defaultBranchRef',
  ])
  const host = new URL(repo.url).hostname
  const endpoint = `repos/${repo.nameWithOwner}/pulls`
  const api = ['api', '--hostname', host]
  const remote = run('git', ['config', '--get', `branch.${branch}.remote`], {
    allowMissing: true,
  })
  const merge = run('git', ['config', '--get-all', `branch.${branch}.merge`], {
    allowMissing: true,
  })
  if (merge.includes('\n'))
    throw new Error('Multiple upstream refs. Select a branch with one upstream.')
  const source = remote ? remoteIdentity(remote) : undefined
  const numbered = merge.match(/^refs\/pull\/(\d+)\/head$/)
  const tracked = source?.startsWith(`${host}/`) && merge.startsWith('refs/heads/')
  let matches: PullRequest[]
  if (numbered && source === identity(repo.url)) {
    // gh pr checkout can track the base repository's numbered ref for a fork.
    matches = [json('gh', [...api, `${endpoint}/${numbered[1]}`])]
  } else {
    const ref = merge.replace(/^refs\/heads\//, '') || branch
    const query = ['-f', 'state=open', '-f', 'per_page=100']
    if (tracked && source) query.push('-f', `head=${source.split('/')[1]}:${ref}`)
    const pages = json<PullRequest[][]>('gh', [
      ...api,
      '--paginate',
      '--slurp',
      '-X',
      'GET',
      endpoint,
      ...query,
    ])
    matches = pages.flat().filter(({ head }) => {
      if (!head.repo || head.ref !== ref) return false
      // Without a verified remote, a branch name alone cannot distinguish forks.
      return tracked ? identity(head.repo.html_url) === source : head.sha === sha
    })
  }
  if (matches.length !== 1 || matches[0].state !== 'open') {
    throw new Error(
      `Expected one identifiable open PR for ${branch} in ${repo.nameWithOwner}. Check its upstream and gh default repo.`
    )
  }
  const { base, head, html_url: url, number } = matches[0]
  if (
    identity(base.repo.html_url) !== identity(repo.url) ||
    new URL(url).hostname !== host
  ) {
    throw new Error('PR base repository differs from the selected repository.')
  }
  const name = base.repo.full_name
  return {
    base,
    head,
    url,
    number,
    repo: host === 'github.com' ? name : `${host}/${name}`,
    slug: `gh:${name}/pr/${number}${host === 'github.com' ? '' : '@' + host}`,
    returnBranch: repo.defaultBranchRef?.name,
    canPull: Boolean(tracked || (numbered && source === identity(repo.url))),
  }
}

export type Review = ReturnType<typeof resolvePR>

export function resolveBase({ base }: Review) {
  const verify = ['rev-parse', '--verify', '--quiet', `${base.sha}^{commit}`]
  if (!run('git', verify, { allowMissing: true })) {
    const remotes = run('git', ['remote']).split('\n').filter(Boolean)
    const remote = remotes.find(
      (r) => remoteIdentity(r) === identity(base.repo.html_url)
    )
    run('git', [
      'fetch',
      '--no-tags',
      '--no-write-fetch-head',
      '--',
      remote ?? base.repo.clone_url,
      base.sha,
    ])
    run('git', verify)
  }
  return base.sha
}
