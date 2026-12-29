import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MANAGED_LABEL,
  activeApiKey,
  exportCredentials,
  getV2ApiKey,
  managedEntries,
  newCredentialId,
  parseExport,
  writeV2ApiKey,
} from '../src/auth-v2.js'

const oldManaged = {
  id: 'cred_old_managed',
  integrationID: 'demo',
  label: MANAGED_LABEL,
  active: true,
  value: { type: 'key', key: 'old-managed-key' },
}

const otherAccount = {
  id: 'cred_other',
  integrationID: 'demo',
  label: 'work',
  active: false,
  value: { type: 'key', key: 'other-key' },
}

function okRun(calls, exported) {
  return async (args, opts = {}) => {
    calls.push({ args, input: opts.input })
    if (args[0] === 'auth' && args[1] === 'export') {
      return { ok: true, code: 0, stdout: JSON.stringify(exported), stderr: '' }
    }
    return { ok: true, code: 0, stdout: '', stderr: '' }
  }
}

test('parseExport handles empty and invalid payloads', () => {
  assert.deepEqual(parseExport(''), [])
  assert.throws(() => parseExport('{}'), /Unexpected auth export format/)
  assert.throws(() => parseExport('not-json'))
})

test('activeApiKey picks the active key entry and ignores non-key values', () => {
  const entries = [
    { integrationID: 'demo', label: 'a', active: false, value: { type: 'key', key: 'old' } },
    { integrationID: 'demo', label: 'b', active: true, value: { type: 'key', key: 'new' } },
    { integrationID: 'demo', label: 'c', active: true, value: { type: 'oauth', access: 'x' } },
  ]
  assert.equal(activeApiKey(entries, 'demo'), 'new')
  assert.equal(activeApiKey([], 'demo'), null)

  const mixed = [
    { integrationID: 'demo', label: MANAGED_LABEL },
    { integrationID: 'demo', label: 'work' },
    { integrationID: 'other', label: MANAGED_LABEL },
  ]
  const managed = managedEntries(mixed, 'demo')
  assert.equal(managed.length, 1)
  assert.equal(managed[0].label, MANAGED_LABEL)
})

test('newCredentialId is unique and prefixed', () => {
  const a = newCredentialId()
  const b = newCredentialId()
  assert.match(a, /^cred_omp_/)
  assert.notEqual(a, b)
})

test('writeV2ApiKey imports and activates a key for a new integration', async () => {
  const calls = []
  const result = await writeV2ApiKey('demo', 'new-key', { run: okRun(calls, []) })

  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0].args, ['auth', 'export'])
  assert.deepEqual(calls[1].args, ['auth', 'import'])

  const imported = JSON.parse(calls[1].input)
  assert.equal(imported.length, 1)
  const entry = imported[0]
  assert.equal(entry.id, result.id)
  assert.equal(entry.integrationID, 'demo')
  assert.equal(entry.label, MANAGED_LABEL)
  assert.equal(entry.active, true)
  assert.deepEqual(entry.value, { type: 'key', key: 'new-key' })
})

test('writeV2ApiKey switches accounts and removes only old managed entries', async () => {
  const calls = []
  const result = await writeV2ApiKey('demo', 'new-key', {
    run: okRun(calls, [oldManaged, otherAccount]),
  })

  assert.deepEqual(
    calls.map((call) => call.args.slice(0, 2)),
    [
      ['auth', 'export'],
      ['auth', 'import'],
      ['auth', 'switch'],
      ['auth', 'logout'],
    ],
  )
  assert.deepEqual(calls[2].args, ['auth', 'switch', 'demo', result.id])
  assert.deepEqual(calls[3].args, ['auth', 'logout', 'demo', oldManaged.id])
})

test('writeV2ApiKey cleans up the new entry when switching fails', async () => {
  const calls = []
  const run = async (args) => {
    calls.push({ args })
    if (args[1] === 'export') return { ok: true, code: 0, stdout: JSON.stringify([oldManaged]), stderr: '' }
    if (args[1] === 'import') return { ok: true, code: 0, stdout: '', stderr: '' }
    if (args[1] === 'switch') return { ok: false, code: 1, stdout: '', stderr: 'switch failed' }
    return { ok: true, code: 0, stdout: '', stderr: '' }
  }
  await assert.rejects(() => writeV2ApiKey('demo', 'new-key', { run }), /switch failed/)
  const last = calls.at(-1)
  assert.deepEqual(last.args.slice(0, 3), ['auth', 'logout', 'demo'])
  assert.equal(calls.length, 4)
})

test('writeV2ApiKey surfaces export/import failures without exposing stdout', async () => {
  const failingExport = async () => ({ ok: false, code: 1, stdout: '{"secret":"x"}', stderr: '' })
  await assert.rejects(() => writeV2ApiKey('demo', 'key', { run: failingExport }), /auth export failed/)

  const run = async (args) => {
    if (args[1] === 'export') return { ok: true, code: 0, stdout: '[]', stderr: '' }
    return { ok: false, code: 1, stdout: '', stderr: 'import failed' }
  }
  await assert.rejects(() => writeV2ApiKey('demo', 'key', { run }), /import failed/)
})

test('getV2ApiKey reads the active key and returns null on failure', async () => {
  assert.equal(
    await getV2ApiKey('demo', { run: okRun([], [oldManaged, otherAccount]) }),
    'old-managed-key',
  )
  const failing = async () => ({ ok: false, code: 1, stdout: '', stderr: 'boom' })
  assert.equal(await getV2ApiKey('demo', { run: failing }), null)
  await assert.rejects(() => exportCredentials({ run: failing }), /boom/)
})
