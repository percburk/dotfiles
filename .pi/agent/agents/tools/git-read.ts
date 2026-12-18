import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { StringEnum } from '@earendil-works/pi-ai'
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'
import { Type, type Static } from 'typebox'

const run = promisify(execFile)
const sha = Type.String({ description: 'Full 40- or 64-digit Git commit ID' })
const parameters = Type.Object(
  {
    op: StringEnum([
      'files',
      'diff',
      'log',
      'merge-base',
      'show',
      'search',
      'tree',
    ] as const),
    head: sha,
    base: Type.Optional(sha),
    path: Type.Optional(
      Type.String({ description: 'Literal repository-relative path' })
    ),
    query: Type.Optional(
      Type.String({ description: 'Literal single-line search term' })
    ),
    offset: Type.Optional(
      Type.Integer({ minimum: 1, description: 'First output line, starting at 1' })
    ),
    limit: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 400,
        description: 'Lines per page (default 160)',
      })
    ),
  },
  { additionalProperties: false }
)

type Request = Static<typeof parameters>

function commit(value?: string) {
  if (!value || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(value)) {
    throw new Error(
      'Supply a full commit SHA, not a branch, option or revision expression.'
    )
  }
  return value
}

function argsFor({ op, head, base, path, query }: Request): string[] {
  commit(head)
  if (
    path !== undefined &&
    (path.includes('\0') || path.split('/').some((p) => !p || p === '.' || p === '..'))
  ) {
    throw new Error(
      'Expected a repository-relative path without empty, . or .. components.'
    )
  }
  const paths = path ? ['--', path] : ['--']
  switch (op) {
    case 'files':
    case 'diff':
      return [
        'diff',
        '--no-color',
        '--no-ext-diff',
        '--no-textconv',
        '--submodule=short',
        op === 'files' ? '--name-status' : '--patch',
        `${commit(base)}...${head}`,
        ...paths,
      ]
    case 'log':
      return [
        'log',
        '--no-color',
        '--no-show-signature',
        '--no-patch',
        '--format=%H %s',
        `${commit(base)}..${head}`,
        ...paths,
      ]
    case 'merge-base':
      return ['merge-base', commit(base), head]
    case 'show':
      if (!path) throw new Error('show requires a file path.')
      return ['cat-file', 'blob', `${head}:${path}`]
    case 'search':
      if (!query || /[\0\r\n]/.test(query))
        throw new Error('search requires a single-line query.')
      return [
        'grep',
        '--no-color',
        '--no-textconv',
        '-n',
        '-I',
        '-F',
        '-e',
        query,
        head,
        ...paths,
      ]
    case 'tree':
      return ['ls-tree', '-r', '--name-only', head, ...paths]
    default:
      throw new Error('Unsupported git_read operation.')
  }
}

function page(text: string, { op, offset = 1, limit = 160 }: Request) {
  if (!text) return '(empty result)'
  if (text.includes('\0'))
    throw new Error('Binary output; review this file separately.')
  const lines = text.replace(/\n$/, '').split('\n')
  if (offset > lines.length) throw new Error(`Only ${lines.length} lines of output.`)
  let result = ''
  for (let n = offset; n <= lines.length; n++) {
    const line = lines[n - 1]
    if (n >= offset + limit || result.length + line.length > 24000) {
      if (!result) throw new Error(`Output line ${n} exceeds 24000 characters.`)
      return result + `[More output: repeat with offset=${n}]`
    }
    result += (op === 'show' ? `${n}:` : '') + line + '\n'
  }
  return result
}

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: 'git_read',
    label: 'Inspect committed code',
    description:
      'files and diff compare base...head (optional path); log lists base..head; merge-base takes both. At head: show a numbered file by path, search for a literal query, or tree to list tracked files. Pass the merge-base SHA as head for old code. Page with offset and limit.',
    parameters,
    async execute(_id, request, signal, _update, ctx) {
      const args = argsFor(request)
      // No shell, inherited Git overrides, worktree filters, remote object fetches or pagers.
      const options = {
        cwd: ctx.cwd,
        signal,
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          LC_ALL: 'C',
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: '/dev/null',
        },
      }
      const { stdout, stderr } = await run(
        'git',
        [
          '--no-pager',
          '--no-optional-locks',
          '--no-lazy-fetch',
          '--no-replace-objects',
          '--literal-pathspecs',
          '-c',
          'core.fsmonitor=false',
          '-c',
          'core.quotePath=false',
          ...args,
        ],
        options
      ).catch((error) => {
        if (request.op === 'search' && error.code === 1 && !error.stderr)
          return { stdout: '', stderr: '' }
        throw error
      })
      // Git may still return useful hunks when it skips expensive rename detection.
      const warning = stderr ? `Git warning: ${stderr.slice(0, 1000).trim()}\n` : ''
      return {
        content: [{ type: 'text', text: warning + page(stdout, request) }],
        details: {},
      }
    },
  })
}
