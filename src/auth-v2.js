import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { opencodeBin } from './opencode-version.js'

export const MANAGED_LABEL = 'opencode-model-picker'
const DEFAULT_TIMEOUT = 20000

export function runOpencode(args, { input, timeoutMs = DEFAULT_TIMEOUT, bin = opencodeBin() } = {}) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(bin, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (err) {
      resolve({ ok: false, code: -1, stdout: '', stderr: err.message })
      return
    }

    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (res) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(res)
    }
    const timer = setTimeout(() => {
      try {
        child.kill('SIGTERM')
      } catch {}
      finish({ ok: false, code: -1, stdout: '', stderr: 'timed out' })
    }, timeoutMs)

    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', (err) => finish({ ok: false, code: -1, stdout: '', stderr: err.message }))
    child.on('close', (code) => finish({ ok: code === 0, code: code ?? -1, stdout, stderr }))

    if (input !== undefined) child.stdin.end(input)
    else child.stdin.end()
  })
}

function cleanError(res, action) {
  const detail = String(res?.stderr ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
  return detail || `${action} failed (exit ${res?.code ?? '?'})`
}

export function parseExport(stdout) {
  const text = String(stdout ?? '').trim()
  if (!text) return []
  const data = JSON.parse(text)
  if (!Array.isArray(data)) throw new Error('Unexpected auth export format')
  return data
}

export function activeApiKey(entries, integrationID) {
  const matches = (Array.isArray(entries) ? entries : []).filter(
    (entry) =>
      entry &&
      entry.integrationID === integrationID &&
      entry.value?.type === 'key' &&
      typeof entry.value.key === 'string',
  )
  const active = matches.find((entry) => entry.active === true)
  return (active ?? matches[0])?.value?.key ?? null
}

export function managedEntries(entries, integrationID) {
  return (Array.isArray(entries) ? entries : []).filter(
    (entry) => entry && entry.integrationID === integrationID && entry.label === MANAGED_LABEL,
  )
}

export function newCredentialId() {
  return `cred_omp_${Date.now().toString(36)}_${randomBytes(8).toString('hex')}`
}

export async function exportCredentials({ run = runOpencode } = {}) {
  const res = await run(['auth', 'export'])
  if (!res.ok) throw new Error(cleanError(res, 'auth export'))
  return parseExport(res.stdout)
}

export async function getV2ApiKey(integrationID, { run = runOpencode } = {}) {
  try {
    const entries = await exportCredentials({ run })
    return activeApiKey(entries, integrationID)
  } catch {
    return null
  }
}

export async function writeV2ApiKey(integrationID, apiKey, { run = runOpencode } = {}) {
  const before = await exportCredentials({ run })
  const oldManaged = managedEntries(before, integrationID)
  const existing = before.some((entry) => entry && entry.integrationID === integrationID)
  const id = newCredentialId()
  const entry = {
    id,
    integrationID,
    label: MANAGED_LABEL,
    active: true,
    value: { type: 'key', key: apiKey },
  }

  const imported = await run(['auth', 'import'], { input: JSON.stringify([entry]) })
  if (!imported.ok) throw new Error(cleanError(imported, 'auth import'))

  if (existing) {
    const switched = await run(['auth', 'switch', integrationID, id])
    if (!switched.ok) {
      // Jangan tinggalkan kredensial managed baru yang tidak aktif.
      await run(['auth', 'logout', integrationID, id])
      throw new Error(cleanError(switched, 'auth switch'))
    }
  }

  for (const old of oldManaged) {
    if (old.id === id) continue
    await run(['auth', 'logout', integrationID, old.id])
  }
  return { id, integrationID, label: MANAGED_LABEL }
}
