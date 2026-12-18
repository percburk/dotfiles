#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { json, requireHerdr, run } from './commands.ts'
import { verifySession } from './herdr.ts'

type Anchor = { file: string; line: number; side: 'new' | 'old'; lines: string[] }
type Draft = { content: string } | ({ content: string } & Anchor)
type Receipt = {
  id: string
  author: string
  content: string
  lifecycle_state: string
  path: string | null
  side: string | null
  start_line: number | null
  end_line: number | null
}

function diffPath(header: string) {
  let path = header.slice(4).split('\t')[0]
  if (path.startsWith('"')) {
    // Git quotes non-ASCII bytes as octal escapes in patch headers.
    const bytes = path.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, escape: string) => {
      if (escape.length === 3) return String.fromCharCode(parseInt(escape, 8))
      return (
        ({ a: '\x07', v: '\v' } as Record<string, string>)[escape] ??
        JSON.parse(`"\\${escape}"`)
      )
    })
    path = Buffer.from(bytes, 'latin1').toString('utf8')
  }
  return path === '/dev/null' ? undefined : path.slice(2)
}

// A range must match one hunk, on one side, including every source line.
export function anchored(diff: string, { file, side, line, lines }: Anchor) {
  let oldPath, newPath
  let inside = false
  let old = 0,
    next = 0,
    matched = 0
  for (const row of diff.split(/\r?\n/)) {
    if (row.startsWith('diff --git ')) {
      oldPath = newPath = undefined
      inside = false
    } else if (!inside && row.startsWith('--- ')) {
      oldPath = diffPath(row)
    } else if (!inside && row.startsWith('+++ ')) {
      newPath = diffPath(row)
    } else if (row.startsWith('@@ ')) {
      const hunk = row.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
      if (!hunk) return false
      old = Number(hunk[1])
      next = Number(hunk[2])
      matched = 0
      inside = true
    } else if (inside && /^[+ -]/.test(row)) {
      const number = side === 'old' ? old : next
      const eligible = side === 'old' ? row[0] === '-' : row[0] !== '-'
      if (
        eligible &&
        (newPath ?? oldPath) === file &&
        number === line + matched &&
        row.slice(1) === lines[matched]
      ) {
        if (++matched === lines.length) return true
      }
      if (row[0] !== '+') old++
      if (row[0] !== '-') next++
    }
  }
  return false
}

function target(data: Draft) {
  if (!('file' in data)) {
    if (Object.keys(data).length !== 1)
      throw new Error('Review-level drafts take only content.')
    return
  }
  const { file, line, lines, side } = data
  if (
    typeof file !== 'string' ||
    !file ||
    !Number.isSafeInteger(line) ||
    line < 1 ||
    !['old', 'new'].includes(side) ||
    !Array.isArray(lines) ||
    !lines.length ||
    !lines.every((value) => typeof value === 'string')
  ) {
    throw new Error(
      'Expected a path, positive line, old/new side and exact source lines.'
    )
  }
  return {
    file,
    line,
    side,
    end_line: lines.length > 1 ? line + lines.length - 1 : undefined,
  }
}

function main() {
  requireHerdr()
  const [slug, pane, githubHead, base] = process.argv.slice(2)
  const match = slug?.match(/^gh:([^/]+\/[^/]+)\/pr\/(\d+)(?:@([^/]+))?$/)
  if (!match || !pane || !githubHead || !base || process.argv.length !== 6) {
    throw new Error('Usage: node draft.ts <slug> <rightPane> <githubHead> <base>')
  }
  const [, name, number, host] = match
  const repo = host ? `${host}/${name}` : name
  const data: Draft = JSON.parse(readFileSync(0, 'utf8'))
  if (typeof data?.content !== 'string' || !data.content.trim())
    throw new Error('Expected nonempty content.')
  const anchor = target(data)
  // Check the revision after retrieving the diff, before treating shifted lines as an anchor error.
  const diff = anchor
    ? run('gh', ['pr', 'diff', number, '-R', repo, '--color', 'never'])
    : ''
  const current = json<{ state: string; headRefOid: string; baseRefOid: string }>(
    'gh',
    ['pr', 'view', number, '-R', repo, '--json', 'headRefOid,baseRefOid,state']
  )
  if (
    current.state !== 'OPEN' ||
    current.headRefOid !== githubHead ||
    current.baseRefOid !== base
  ) {
    throw new Error('GitHub revision changed. Keep this finding in Pi.')
  }
  verifySession(repo, slug, pane)
  if ('file' in data && !anchored(diff, data))
    throw new Error('Invalid anchor. No draft written.')
  const session = ['--session', slug]
  const input = JSON.stringify({
    ...anchor,
    content: data.content,
    username: 'review-pr',
  })
  const receipt = json<Receipt>(
    'tuicr',
    ['review', 'add', ...session, '--username', 'review-pr', '--input', '-'],
    { input }
  )
  console.log(JSON.stringify(receipt))
  const stored = json<Receipt[]>('tuicr', ['review', 'comments', ...session])
  const item = stored.find((row) => row.id === receipt.id)
  if (
    !receipt.id ||
    !item ||
    item.lifecycle_state !== 'local_draft' ||
    item.author !== 'review-pr' ||
    item.content !== data.content ||
    (item.path ?? null) !== (anchor?.file ?? null) ||
    (item.side ?? null) !== (anchor?.side ?? null) ||
    (item.start_line ?? null) !== (anchor?.line ?? null) ||
    (item.end_line ?? item.start_line ?? null) !==
      (anchor?.end_line ?? anchor?.line ?? null)
  ) {
    throw new Error(
      'Draft changed or missing after write. Inspect the session; do not retry blindly.'
    )
  }
}

if (import.meta.main) {
  try {
    main()
  } catch (error) {
    console.error('draft:', error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
