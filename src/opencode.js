import { copyFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { ensureDir, opencodeConfigPath, parseJsonc, readFileSafe, writeFileAtomic } from './utils.js'
import { t, formatNumber } from './i18n.js'
import { getGoModelMeta } from './go-models.js'

export function readOpencodeConfig(lang = 'en') {
  const path = opencodeConfigPath()
  const raw = readFileSafe(path)
  if (raw === null) {
    return { config: {}, path, exists: false }
  }
  try {
    const config = parseJsonc(raw)
    return { config, path, exists: true }
  } catch (err) {
    throw new Error(t(lang, 'errParseConfig', { path, msg: err.message }))
  }
}

// Peta endpoint -> paket AI SDK yang dipakai opencode.
export function npmForApi(api) {
  if (api === 'messages') return '@ai-sdk/anthropic'
  if (api === 'responses') return '@ai-sdk/openai'
  return '@ai-sdk/openai-compatible'
}

/**
 * Bangun struktur blok model sesuai skema opencode.
 * @param {Array} orderedModels - array {id, shortName, vision, api?}
 *   api: 'chat' | 'messages' | 'responses' (hasil deteksi endpoint Go).
 *   Untuk OpenCode Go, model minimax/qwen butuh @ai-sdk/anthropic (/messages)
 *   dan muse-spark/grok/luna butuh @ai-sdk/openai (/responses).
 *   Lihat https://opencode.ai/docs/go/#endpoints
 * @param {Object} opts
 * @param {string} opts.numbering - gaya penomoran: '01.', '1.', '001.', '01 -', 'none'
 * @param {string} opts.defaultNpm - npm default provider-level
 * @param {boolean} opts.go - true untuk OpenCode Go: tulis capabilities + limit
 *   agar OpenCode otomatis membuat model variants (mis. low/medium/high).
 */
export function buildModelsBlock(
  orderedModels,
  { numbering = '01.', defaultNpm = '@ai-sdk/openai-compatible', go = false } = {},
) {
  const models = {}
  orderedModels.forEach((m, i) => {
    const prefix = formatNumber(i, numbering)
    const entry = {
      name: `${prefix}${m.shortName}`,
      modalities: {
        input: m.vision ? ['text', 'image'] : ['text'],
        output: ['text'],
      },
    }

    if (go) {
      // Metadata OpenCode Go (dari models.dev). `reasoning` memicu variants,
      // dan `limit.output` wajib agar varian Anthropic (@ai-sdk/anthropic)
      // tidak menghasilkan budgetTokens negatif (lihat ProviderTransform.variants).
      const meta = getGoModelMeta(m.id)
      entry.reasoning = meta.reasoning !== false
      entry.limit = {
        context: m.contextLength ?? meta.context,
        output: m.maxOutput ?? meta.output,
      }
      if (Array.isArray(meta.input) && meta.input.length > 0) {
        entry.modalities = { input: meta.input, output: ['text'] }
      }
    }

    // Override per-model hanya untuk minoritas, agar sesedikit mungkin bergantung
    // pada provider.npm per-model (lihat anomalyco/opencode#31919/#33888).
    const needNpm = m.api ? npmForApi(m.api) : null
    if (needNpm && needNpm !== defaultNpm) {
      entry.provider = { npm: needNpm }
    }
    models[m.id] = entry
  })
  return models
}

/**
 * Bangun blok provider opencode.
 * `name` sengaja selalu sama dengan `key` yang diketik user, agar label
 * provider di OpenCode konsisten dengan key-nya.
 * @param {Object} opts
 * @param {string} opts.key - provider key di opencode
 * @param {string} opts.npm - npm provider-level
 * @param {string} opts.baseURL
 * @param {string} opts.apiKey
 * @param {Object} opts.models - hasil buildModelsBlock
 */
export function buildProviderBlock({ key, npm, baseURL, apiKey, models }) {
  const options = { baseURL }
  if (apiKey) options.apiKey = apiKey
  return {
    npm,
    name: key,
    options,
    models,
  }
}

export function v2PackageForNpm(npm) {
  if (!npm) return npm
  if (npm.startsWith('aisdk:') || npm.startsWith('@opencode/') || npm.startsWith('file:')) return npm
  return `aisdk:${npm}`
}

export function buildModelsBlockV2(
  orderedModels,
  { numbering = '01.', defaultNpm = '@ai-sdk/openai-compatible', go = false } = {},
) {
  const models = {}
  orderedModels.forEach((m, i) => {
    const prefix = formatNumber(i, numbering)
    let input = m.vision ? ['text', 'image'] : ['text']
    const capabilities = { input, output: ['text'] }
    const entry = { name: `${prefix}${m.shortName}`, capabilities }

    if (go) {
      const meta = getGoModelMeta(m.id)
      if (Array.isArray(meta.input) && meta.input.length > 0) {
        input = [...meta.input]
        capabilities.input = input
      }
      if (meta.reasoning !== false) {
        capabilities.reasoning = { supported: true, ...(meta.reasoningConfig ?? {}) }
      }
      entry.limit = {
        context: m.contextLength ?? meta.context,
        output: m.maxOutput ?? meta.output,
      }
    }

    const needNpm = m.api ? npmForApi(m.api) : null
    if (needNpm && needNpm !== defaultNpm) {
      entry.package = v2PackageForNpm(needNpm)
    }
    models[m.id] = entry
  })
  return models
}

export function buildProviderBlockV2({ key, npm, baseURL, apiKey, models }) {
  const settings = { baseURL }
  if (apiKey) settings.apiKey = apiKey
  return {
    name: key,
    package: v2PackageForNpm(npm),
    settings,
    models,
  }
}

export function detectConfigFormat(config, major = 2) {
  if (config && typeof config === 'object') {
    if (config.providers && typeof config.providers === 'object') return 'v2'
    if (config.provider && typeof config.provider === 'object') return 'v1'
  }
  return major >= 2 ? 'v2' : 'v1'
}

/**
 * Tentukan npm provider-level dari api yang paling banyak dipakai.
 * Mayoritas dipasang di level provider, minoritas diberi override per-model,
 * sehingga sesedikit mungkin bergantung pada override per-model.
 */
export function pickProviderNpm(orderedModels, fallback = '@ai-sdk/openai-compatible') {
  const counts = new Map()
  for (const m of orderedModels ?? []) {
    const api = m.api || 'chat'
    counts.set(api, (counts.get(api) ?? 0) + 1)
  }
  if (counts.size === 0) return fallback
  let topApi = 'chat'
  let topCount = -1
  for (const [api, count] of counts) {
    if (count > topCount) {
      topCount = count
      topApi = api
    }
  }
  return npmForApi(topApi)
}

function providerMap(config, format) {
  return format === 'v2' ? config.providers : config.provider
}

export function providerExists(providerKey, lang = 'en', format = 'v1') {
  const { config } = readOpencodeConfig(lang)
  const map = providerMap(config, format)
  return !!(map && map[providerKey])
}

export function providerModelCount(providerKey, lang = 'en', format = 'v1') {
  const { config } = readOpencodeConfig(lang)
  const map = providerMap(config, format)
  return Object.keys(map?.[providerKey]?.models ?? {}).length
}

export function writeOpencodeConfig(providerKey, providerBlock, lang = 'en', format = 'v1') {
  const { config, path, exists } = readOpencodeConfig(lang)
  const field = format === 'v2' ? 'providers' : 'provider'
  if (!config[field]) config[field] = {}

  // Backup file asli sebelum ditulis ulang (komentar/format asli tidak dipertahankan).
  const backupPath = `${path}.bak`
  let backedUp = false
  if (exists) {
    try {
      copyFileSync(path, backupPath)
      backedUp = true
    } catch {
      backedUp = false
    }
  }

  // simpan opsi provider lain jika ada
  const existing = config[field][providerKey]
  config[field][providerKey] = {
    ...(existing ?? {}),
    ...providerBlock,
  }

  ensureDir(dirname(path))
  const out = JSON.stringify(config, null, 2) + '\n'
  writeFileAtomic(path, out)
  return { path, backupPath: backedUp ? backupPath : null }
}
