import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { opencodeAuthPath, opencodeConfigPath, opencodeDataDir, parseJsonc } from './utils.js'

export function opencodeBin() {
  return process.env.OPENCODE_BIN || 'opencode'
}

function parseMajor(text) {
  const match = String(text ?? '').match(/(\d+)\.(\d+)(?:\.(\d+))?/)
  if (!match) return null
  const major = Number(match[1])
  return major >= 2 ? 2 : 1
}

function detectFromCli() {
  try {
    const res = spawnSync(opencodeBin(), ['--version'], {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    })
    if (res.error || res.status !== 0) return null
    return parseMajor(`${res.stdout ?? ''}\n${res.stderr ?? ''}`)
  } catch {
    return null
  }
}

function detectFromConfig() {
  try {
    const raw = readFileSync(opencodeConfigPath(), 'utf8')
    const config = parseJsonc(raw)
    if (config && typeof config === 'object') {
      if (config.providers && typeof config.providers === 'object') return 2
      if (config.provider && typeof config.provider === 'object') return 1
    }
  } catch {}
  return null
}

function detectFromFiles() {
  const dbPath = process.env.OPENCODE_DB || join(opencodeDataDir(), 'opencode.db')
  if (existsSync(dbPath)) {
    let db
    try {
      db = new DatabaseSync(dbPath, { readOnly: true, timeout: 1000 })
      const row = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'credential'").get()
      if (row) return 2
    } catch {
      // Database sibuk/format lain: lanjut ke heuristik file.
    } finally {
      try {
        db?.close()
      } catch {}
    }
  }
  if (existsSync(opencodeAuthPath())) return 1
  return null
}

export function detectOpencodeVersion({ setting = 'auto' } = {}) {
  if (setting === 'v1') return { major: 1, label: 'v1', source: 'setting' }
  if (setting === 'v2') return { major: 2, label: 'v2', source: 'setting' }

  const fromCli = detectFromCli()
  if (fromCli) return { major: fromCli, label: `v${fromCli}`, source: 'cli' }

  const fromConfig = detectFromConfig()
  if (fromConfig) return { major: fromConfig, label: `v${fromConfig}`, source: 'config' }

  const fromFiles = detectFromFiles()
  if (fromFiles) return { major: fromFiles, label: `v${fromFiles}`, source: 'files' }

  return { major: 2, label: 'v2', source: 'default' }
}
