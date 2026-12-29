import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { detectOpencodeVersion } from '../src/opencode-version.js'

function withTempEnv(fn) {
  const base = mkdtempSync(join(tmpdir(), 'omp-version-'))
  const keys = ['XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'OPENCODE_CONFIG_DIR', 'OPENCODE_DB', 'OPENCODE_BIN']
  const prev = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  try {
    process.env.XDG_CONFIG_HOME = join(base, 'config')
    process.env.XDG_DATA_HOME = join(base, 'data')
    delete process.env.OPENCODE_CONFIG_DIR
    delete process.env.OPENCODE_DB
    process.env.OPENCODE_BIN = join(base, 'missing-opencode')
    return fn(base)
  } finally {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key]
      else process.env[key] = prev[key]
    }
    rmSync(base, { recursive: true, force: true })
  }
}

test('detectOpencodeVersion respects explicit settings', () => {
  assert.equal(detectOpencodeVersion({ setting: 'v1' }).major, 1)
  assert.equal(detectOpencodeVersion({ setting: 'v2' }).major, 2)
})

test('detectOpencodeVersion falls back to config shape when CLI is missing', () => {
  withTempEnv((base) => {
    const dir = join(base, 'config', 'opencode')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'opencode.jsonc')

    writeFileSync(file, JSON.stringify({ providers: { demo: {} } }), 'utf8')
    const v2 = detectOpencodeVersion()
    assert.equal(v2.major, 2)
    assert.equal(v2.source, 'config')

    writeFileSync(file, JSON.stringify({ provider: { demo: {} } }), 'utf8')
    const v1 = detectOpencodeVersion()
    assert.equal(v1.major, 1)
    assert.equal(v1.source, 'config')
  })
})

test('detectOpencodeVersion parses opencode --version output', { skip: process.platform === 'win32' }, () => {
  withTempEnv((base) => {
    const bin = join(base, 'fake-opencode')
    writeFileSync(bin, '#!/bin/sh\necho "opencode v2.6.7"\n', 'utf8')
    chmodSync(bin, 0o755)
    process.env.OPENCODE_BIN = bin

    const res = detectOpencodeVersion()
    assert.equal(res.major, 2)
    assert.equal(res.label, 'v2')
    assert.equal(res.source, 'cli')
  })
})
