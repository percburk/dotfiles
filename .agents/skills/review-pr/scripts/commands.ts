import { spawnSync } from 'node:child_process'
import { accessSync, constants, realpathSync, statSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'

export function requireTools(...names: string[]) {
  const dirs = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
  for (const name of names) {
    const found = dirs.some((dir) => {
      try {
        const candidate = join(dir, name)
        accessSync(candidate, constants.X_OK)
        return statSync(candidate).isFile()
      } catch {
        return false
      }
    })
    if (!found) throw new Error(`Missing command: ${name}`)
  }
}

export function canonical(path: string): string {
  try {
    return realpathSync(path)
  } catch {
    // Git also lists registered worktrees whose directories no longer exist.
    return resolve(path)
  }
}

export function quote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`
}

type Options = {
  cwd?: string
  input?: string
  timeout?: number
  allowMissing?: boolean
}

export function run(tool: string, args: string[], options: Options = {}): string {
  const result = spawnSync(tool, args, {
    cwd: options.cwd,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    encoding: 'utf8',
    input: options.input ?? '',
    timeout: options.timeout ?? 60_000,
    maxBuffer: 64 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (options.allowMissing && result.status === 1) return ''
  if (result.status !== 0) {
    const detail =
      result.stderr.trim() ||
      result.stdout.trim() ||
      result.signal ||
      `exit ${result.status}`
    throw new Error(`${tool} ${args[0]}: ${detail}`)
  }
  return result.stdout.replace(/\n$/, '')
}

export function json<T>(tool: string, args: string[], options?: Options): T {
  return JSON.parse(run(tool, args, options))
}

export function requireHerdr() {
  if (process.env.HERDR_ENV !== '1') throw new Error('run this inside Herdr')
}
