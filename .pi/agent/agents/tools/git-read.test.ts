import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'

// Exercise the same extension loader and tool that run in the managed Pi install.
const install = join(homedir(), '.pi/agent/install')
const version = readFileSync(join(install, 'current-version'), 'utf8').trim()
const sdk = join(
  install,
  'releases',
  version,
  'node_modules/@earendil-works/pi-coding-agent/dist'
)
const { loadExtensions } = await import(join(sdk, 'core/extensions/loader.js'))
const cwd = mkdtempSync(join(tmpdir(), 'code-review-axis-'))
after(() => rmSync(cwd, { recursive: true, force: true }))
const extension = resolve(import.meta.dirname, './git-read.ts')
const { extensions, errors } = await loadExtensions([extension], cwd)
assert.deepEqual(errors, [])
assert.deepEqual([...extensions[0].tools.keys()], ['git_read'])
const tool = extensions[0].tools.get('git_read').definition

function git(...args: string[]) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    },
  }).trim()
}
function snapshot(message: string) {
  git('add', '--all')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '-qm',
    message
  )
  return git('rev-parse', 'HEAD')
}

git('init', '-q', '-b', 'main')
const path = 'a [x].txt'
writeFileSync(join(cwd, path), 'original\n')
const removed = ['old1.txt', 'old2.txt']
for (const file of removed) writeFileSync(join(cwd, file), `obsolete ${file}\n`)
const common = snapshot('start')
writeFileSync(join(cwd, 'base-only'), 'unrelated\n')
const base = snapshot('advance main')
git('switch', '-qc', 'feature', common)
writeFileSync(join(cwd, path), 'new\nother\nlast\n')
writeFileSync(join(cwd, 'a x.txt'), 'not the same file\n')
writeFileSync(join(cwd, '--output=bad'), 'literal name\n')
for (const file of removed) rmSync(join(cwd, file))
const head = snapshot('feature change')
writeFileSync(join(cwd, path), 'dirty\n')
const status = git('status', '--porcelain')

async function read(op: string, extra: Record<string, unknown> = {}): Promise<string> {
  const result = await tool.execute(
    'test',
    { op, head, ...extra },
    undefined,
    undefined,
    { cwd }
  )
  return result.content[0].text
}

test('diff and history use the pinned three-dot comparison and two-dot range', async () => {
  assert.equal((await read('merge-base', { base })).trim(), common)
  assert.equal(await read('log', { base }), `${head} feature change\n`)
  const files = await read('files', { base })
  assert.ok(files.includes(path))
  assert.doesNotMatch(files, /base-only/)
  const diff = await read('diff', { base, path })
  assert.match(diff, /-original\n\+new/)
  assert.doesNotMatch(diff, /dirty|not the same file/)
})

test('show pages numbered lines at either commit, ignoring dirty files', async () => {
  assert.equal(await read('show', { path, head: common }), '1:original\n')
  assert.match(await read('show', { path, limit: 1 }), /^1:new\n.*offset=2/)
  assert.equal(await read('show', { path, offset: 2 }), '2:other\n3:last\n')
  await assert.rejects(read('show', { path, offset: 5 }), /Only 3 lines/)
})

test('tree and search use committed content and literal inputs', async () => {
  assert.equal(await read('tree', { path }), path + '\n')
  assert.match(await read('search', { query: 'other', path }), /:2:other/)
  assert.equal(await read('search', { query: 'dirty' }), '(empty result)')
  assert.equal(await read('search', { query: '.*' }), '(empty result)')
  assert.match(await read('diff', { base, path: '--output=bad' }), /\+literal name/)
})

test('rejects arbitrary commands, non-pinned refs and path traversal', async () => {
  assert.equal(tool.parameters.additionalProperties, false)
  await assert.rejects(read('checkout'), /Unsupported/)
  await assert.rejects(read('diff', { base: '--output=bad' }), /full commit/)
  await assert.rejects(read('show', { head: 'HEAD', path }), /full commit/)
  for (const p of ['/etc/hosts', '../outside', 'a/../b', 'a\0b']) {
    await assert.rejects(read('show', { path: p }), /relative path/)
  }
  await assert.rejects(read('search', { query: 'x\ny' }), /single-line/)
  assert.equal(git('status', '--porcelain'), status)
  assert.equal(git('rev-parse', 'HEAD'), head)
})

test('Git warnings do not hide a successful diff', async () => {
  git('config', 'diff.renameLimit', '1')
  try {
    const diff = await read('diff', { base })
    assert.match(diff, /Git warning: .*rename detection/i)
    assert.match(diff, /-original\n\+new/)
  } finally {
    git('config', '--unset', 'diff.renameLimit')
  }
})
