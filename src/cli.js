#!/usr/bin/env node
import {
  intro,
  outro,
  text,
  password,
  select,
  multiselect,
  spinner,
  cancel,
  isCancel,
  log,
  confirm,
} from '@clack/prompts'
import pc from 'picocolors'
import {
  loadAppConfig,
  saveAppConfig,
  upsertProvider,
  updateProvider,
  deleteProvider,
  loadRawAppConfig,
  ensureMachineEncryption,
  migrateFromPassword,
} from './config.js'
import { listModels, testModel, sleep, isOpencodeZen, guessApi } from './provider.js'
import { attachScores, sortByScore, sortByName } from './scoring.js'
import {
  buildModelsBlock,
  buildProviderBlock,
  buildModelsBlockV2,
  buildProviderBlockV2,
  detectConfigFormat,
  pickProviderNpm,
  writeOpencodeConfig,
  readOpencodeConfig,
  providerExists,
  providerModelCount,
} from './opencode.js'
import { getAuthApiKey, getAuthEntry, writeAuthApiKey, renameAuthKey } from './auth.js'
import { getV2ApiKey, writeV2ApiKey } from './auth-v2.js'
import { detectOpencodeVersion } from './opencode-version.js'
import { fetchLatestRelease } from './update.js'
import { existsSync } from 'node:fs'
import { APP_NAME, appConfigPath, opencodeAuthPath } from './utils.js'
import { t, formatNumber, NUMBERING_STYLES } from './i18n.js'

const BACK = Symbol('back')

// @clack/prompts memetakan ESC dan Ctrl+C ke cancel yang sama.
// Listener ini mencatat nama tombol terakhir agar keduanya bisa dibedakan:
// ESC = kembali ke langkah sebelumnya, Ctrl+C = keluar.
let lastKeyName = null
if (process.stdin?.isTTY) {
  process.stdin.on('keypress', (str, key) => {
    if (key?.name) lastKeyName = key.name
    else if (str === '\x1b') lastKeyName = 'escape'
  })
}

function isBack(value) {
  return isCancel(value) && lastKeyName === 'escape'
}

function isQuit(value) {
  return isCancel(value) && lastKeyName !== 'escape'
}

function oneLine(str, max = 80) {
  return String(str ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

async function main() {
  const rawConfig = loadRawAppConfig()
  let lang = rawConfig.settings.language
  const tr = (key, params) => t(lang, key, params)

  intro(pc.bold(pc.cyan(` ${APP_NAME} — ${tr('intro')}`)))

  if (rawConfig.security?.mode === 'password' && !(await migrateLegacyConfig(lang))) {
    return handleCancel(lang)
  }

  let config = loadAppConfig()
  lang = config.settings.language
  ensureMachineEncryption()
  let ocVersion = detectOpencodeVersion({ setting: config.settings.opencodeVersion })

  // ---------- First run: if no config file, prompt all settings ----------
  if (!existsSync(appConfigPath())) {
    log.message(pc.bold(t(lang, 'firstRunTitle')))
    log.info(t(lang, 'firstRunDesc'))

    // ESC = kembali ke langkah sebelumnya; Ctrl+C = keluar.
    const setupSteps = ['language', 'timeout', 'numbering', 'sort']
    for (let i = 0; i < setupSteps.length; ) {
      const step = setupSteps[i]

      if (step === 'language') {
        const langPick = await select({
          message: t(lang, 'languagePrompt'),
          options: [
            { value: 'en', label: t(lang, 'languageEn') },
            { value: 'id', label: t(lang, 'languageId') },
          ],
        })
        if (isCancel(langPick)) {
          if (isBack(langPick) && i > 0) {
            i--
            continue
          }
          return handleCancel(lang)
        }
        config.settings.language = langPick
        lang = langPick
        saveAppConfig(config)
        log.success(t(lang, 'languageUpdated', { lang: langPick === 'en' ? 'English' : 'Indonesia' }))
        i++
      } else if (step === 'timeout') {
        const picked = await text({
          message: t(lang, 'timeoutPromptSettings'),
          initialValue: String(config.settings.timeout),
          validate: (v) => {
            const n = Number(v)
            if (!Number.isInteger(n) || n < 1 || n > 300) return t(lang, 'timeoutValidation')
            return undefined
          },
        })
        if (isCancel(picked)) {
          if (isBack(picked)) {
            i--
            continue
          }
          return handleCancel(lang)
        }
        config.settings.timeout = Number(picked)
        saveAppConfig(config)
        log.success(t(lang, 'timeoutUpdated', { sec: config.settings.timeout }))
        i++
      } else if (step === 'numbering') {
        const picked = await select({
          message: t(lang, 'numberingPrompt'),
          options: Object.keys(NUMBERING_STYLES).map((k) => {
            const label = NUMBERING_STYLES[k].label[lang]
            const preview = `${formatNumber(0, k)}model-a | ${formatNumber(1, k)}model-b | ${formatNumber(9, k)}model-j`
            return { value: k, label: `${k} — ${label} ${pc.dim(`(${preview})`)}` }
          }),
        })
        if (isCancel(picked)) {
          if (isBack(picked)) {
            i--
            continue
          }
          return handleCancel(lang)
        }
        config.settings.numbering = picked
        saveAppConfig(config)
        log.success(t(lang, 'numberingUpdated', { style: picked }))
        i++
      } else if (step === 'sort') {
        const picked = await select({
          message: t(lang, 'sortPrompt'),
          options: [
            { value: 'score', label: t(lang, 'sortScore') },
            { value: 'name', label: t(lang, 'sortName') },
          ],
          initialValue: config.settings.sort,
        })
        if (isCancel(picked)) {
          if (isBack(picked)) {
            i--
            continue
          }
          return handleCancel(lang)
        }
        config.settings.sort = picked
        saveAppConfig(config)
        log.success(t(lang, 'sortUpdated', { sort: picked }))
        i++
      }
    }
    // reload to ensure consistency
    config = loadAppConfig()
    lang = config.settings.language
    log.message(pc.green(`${t(lang, 'firstRunTitle')} — ${t(lang, 'pressEnterToContinue')}`))
  }

  // settings handler defined as closure to mutate lang/config
  async function handleSettingsMenu() {
    while (true) {
      config = loadAppConfig()
      lang = config.settings.language
      const curLangLabel = lang === 'en' ? t(lang, 'languageEn') : t(lang, 'languageId')
      const timeout = config.settings.timeout
      const numbering = config.settings.numbering
      const numberingPreview = `${formatNumber(0, numbering)}example-model`

      const choice = await select({
        message: t(lang, 'settingsTitle'),
        options: [
          { value: 'language', label: `${t(lang, 'settingsLanguage')}: ${curLangLabel}` },
          { value: 'timeout', label: `${t(lang, 'settingsTimeout')}: ${timeout}s` },
          {
            value: 'numbering',
            label: `${t(lang, 'settingsNumbering')}: ${numbering} ${pc.dim(`(${t(lang, 'numberingPreview', { preview: numberingPreview })})`)}`,
          },
          {
            value: 'sort',
            label: `${t(lang, 'settingsSort')}: ${config.settings.sort === 'name' ? t(lang, 'sortName') : t(lang, 'sortScore')}`,
          },
          {
            value: 'storage',
            label: `${t(lang, 'settingsStorage')}: ${
              config.settings.credentialStorage === 'auth'
                ? ocVersion.major === 2
                  ? t(lang, 'storageAuthV2')
                  : t(lang, 'storageAuth')
                : t(lang, 'storageConfig')
            }`,
          },
          {
            value: 'opencodeVersion',
            label: `${t(lang, 'settingsOpencodeVersion')}: ${
              config.settings.opencodeVersion === 'auto'
                ? `${t(lang, 'versionAuto')} (${ocVersion.label})`
                : config.settings.opencodeVersion
            }`,
          },
          {
            value: 'updates',
            label: `${t(lang, 'settingsUpdateCheck')}: ${config.settings.checkUpdates ? t(lang, 'toggleOn') : t(lang, 'toggleOff')}`,
          },
          { value: 'back', label: pc.green(t(lang, 'settingsBack')) },
        ],
      })
      if (isCancel(choice)) {
        if (isBack(choice)) return
        return handleCancel(lang)
      }
      if (choice === 'back') break

      if (choice === 'language') {
        const langPick = await select({
          message: t(lang, 'languagePrompt'),
          options: [
            { value: 'en', label: t(lang, 'languageEn') },
            { value: 'id', label: t(lang, 'languageId') },
          ],
        })
        if (isCancel(langPick)) {
          if (isBack(langPick)) continue
          return handleCancel(lang)
        }
        config.settings.language = langPick
        saveAppConfig(config)
        lang = langPick
        log.success(t(lang, 'languageUpdated', { lang: langPick === 'en' ? 'English' : 'Indonesia' }))
      } else if (choice === 'timeout') {
        const newTimeout = await text({
          message: t(lang, 'timeoutPromptSettings'),
          initialValue: String(config.settings.timeout),
          validate: (v) => {
            const n = Number(v)
            if (!Number.isInteger(n) || n < 1 || n > 300) return t(lang, 'timeoutValidation')
            return undefined
          },
        })
        if (isCancel(newTimeout)) {
          if (isBack(newTimeout)) continue
          return handleCancel(lang)
        }
        config.settings.timeout = Number(newTimeout)
        saveAppConfig(config)
        log.success(t(lang, 'timeoutUpdated', { sec: config.settings.timeout }))
      } else if (choice === 'numbering') {
        const numberingChoice = await select({
          message: t(lang, 'numberingPrompt'),
          options: Object.keys(NUMBERING_STYLES).map((k) => {
            const styleLabel = NUMBERING_STYLES[k].label[lang]
            const preview = `${formatNumber(0, k)}model-a | ${formatNumber(1, k)}model-b | ${formatNumber(9, k)}model-j`
            return {
              value: k,
              label: `${k} — ${styleLabel} ${pc.dim(`(${preview})`)}`,
            }
          }),
        })
        if (isCancel(numberingChoice)) {
          if (isBack(numberingChoice)) continue
          return handleCancel(lang)
        }
        config.settings.numbering = numberingChoice
        saveAppConfig(config)
        log.success(t(lang, 'numberingUpdated', { style: numberingChoice }))
      } else if (choice === 'sort') {
        const sortChoice = await select({
          message: t(lang, 'sortPrompt'),
          options: [
            { value: 'score', label: t(lang, 'sortScore') },
            { value: 'name', label: t(lang, 'sortName') },
          ],
          initialValue: config.settings.sort,
        })
        if (isCancel(sortChoice)) {
          if (isBack(sortChoice)) continue
          return handleCancel(lang)
        }
        config.settings.sort = sortChoice
        saveAppConfig(config)
        log.success(t(lang, 'sortUpdated', { sort: sortChoice }))
      } else if (choice === 'storage') {
        const picked = await select({
          message: t(lang, 'settingsStorage'),
          options: [
            { value: 'auth', label: t(lang, 'storageAuth') },
            { value: 'config', label: t(lang, 'storageConfig') },
          ],
          initialValue: config.settings.credentialStorage,
        })
        if (isCancel(picked)) {
          if (isBack(picked)) continue
          return handleCancel(lang)
        }
        config.settings.credentialStorage = picked
        saveAppConfig(config)
        log.success(
          t(lang, 'storageUpdated', {
            storage:
              picked === 'auth'
                ? ocVersion.major === 2
                  ? t(lang, 'storageAuthV2')
                  : t(lang, 'storageAuth')
                : t(lang, 'storageConfig'),
          }),
        )
      } else if (choice === 'opencodeVersion') {
        const picked = await select({
          message: t(lang, 'opencodeVersionPrompt'),
          options: [
            { value: 'auto', label: t(lang, 'versionAuto') },
            { value: 'v1', label: t(lang, 'versionV1') },
            { value: 'v2', label: t(lang, 'versionV2') },
          ],
          initialValue: config.settings.opencodeVersion,
        })
        if (isCancel(picked)) {
          if (isBack(picked)) continue
          return handleCancel(lang)
        }
        config.settings.opencodeVersion = picked
        saveAppConfig(config)
        ocVersion = detectOpencodeVersion({ setting: picked })
        log.success(t(lang, 'versionUpdated', { version: ocVersion.label }))
      } else if (choice === 'updates') {
        config.settings.checkUpdates = !config.settings.checkUpdates
        saveAppConfig(config)
        log.success(
          t(lang, 'updateCheckUpdated', {
            status: config.settings.checkUpdates ? t(lang, 'toggleOn') : t(lang, 'toggleOff'),
          }),
        )
      }
    }
  }

  if (config.settings.checkUpdates) {
    await runUpdateCheck(lang, { manual: false })
  }

  appLoop: while (true) {
    // ---------- 1. Provider ----------
    let provider
    while (true) {
    config = loadAppConfig()
    lang = config.settings.language
    const hasSaved = config.providers.length > 0
    const options = []
    if (hasSaved) options.push({ value: 'use', label: t(lang, 'actionUse') })
    if (hasSaved) options.push({ value: 'manage', label: t(lang, 'actionManage') })
    options.push({ value: 'new', label: t(lang, 'actionNew') })
    options.push({ value: 'settings', label: t(lang, 'actionSettings') })
    options.push({ value: 'updates', label: t(lang, 'actionUpdates') })
    if (hasSaved) options.push({ value: 'exit', label: pc.red(t(lang, 'actionExit')) })

    const startChoice = await select({
      message: t(lang, 'chooseAction'),
      options,
    })
    if (isCancel(startChoice)) return handleCancel(lang)
    if (startChoice === 'exit') {
      outro(pc.yellow(t(lang, 'outroDone')))
      return
    }
    if (startChoice === 'manage') {
      await manageProviders(lang, ocVersion)
      continue
    }
    if (startChoice === 'settings') {
      await handleSettingsMenu()
      // refresh intro? just continue loop (lang may have changed, re-show intro? keep simple)
      continue
    }
    if (startChoice === 'updates') {
      await runUpdateCheck(lang, { manual: true })
      continue
    }

    if (startChoice === 'use') {
      const names = config.providers.map((p, i) => ({
        value: i,
        label: `${p.name} — ${p.baseURL}`,
      }))
      const picked = await select({
        message: t(lang, 'chooseProvider'),
        options: names,
      })
      if (isCancel(picked)) {
        // ESC = kembali ke menu utama; Ctrl+C = keluar.
        if (isBack(picked)) continue
        return handleCancel(lang)
      }
      provider = { ...config.providers[picked] }
    } else {
      const added = await addNewProvider(config, lang, ocVersion)
      if (added === BACK) continue
      provider = added
    }
    break
  }

  // ---------- 2. Ambil model ----------
  const s = spinner()
  s.start(t(lang, 'fetchingModels'))
  let models
  try {
    models = await listModels({ baseURL: provider.baseURL, apiKey: provider.apiKey, lang })
    s.stop(t(lang, 'foundModels', { count: models.length }))
  } catch (err) {
    s.stop(t(lang, 'failedFetch'))
    log.error(err.message)
    continue appLoop
  }

  // ---------- 3-9. Pilih model -> tes -> urutkan -> simpan ----------
  // ESC = kembali ke langkah sebelumnya, Ctrl+C = keluar.
  let step = 'mode'
  let mode = null
  let toTest = []
  let runTest = true
  let results = []
  let ranked = []
  let showScore = true
  let key = ''
  let shortNames = null

  while (true) {
    // ---------- 3. Pilih model ----------
    if (step === 'mode') {
      const picked = await select({
        message: t(lang, 'selectModePrompt', { count: models.length }),
        options: [
          { value: 'all', label: t(lang, 'selectAll', { count: models.length }) },
          { value: 'custom', label: t(lang, 'selectCustom') },
        ],
      })
      if (isCancel(picked)) {
        // ESC = kembali ke menu provider (refetch), Ctrl+C = keluar.
        if (isBack(picked)) continue appLoop
        return handleCancel(lang)
      }
      mode = picked
      if (mode === 'all') {
        toTest = models
        step = 'testConfirm'
      } else {
        step = 'custom'
      }
      continue
    }

    if (step === 'custom') {
      const selected = await multiselect({
        message: t(lang, 'selectModels'),
        options: models.map((m) => ({ value: m.id, label: m.id })),
        required: false,
        maxItems: 40,
      })
      if (isCancel(selected)) {
        if (isBack(selected)) {
          step = 'mode'
          continue
        }
        return handleCancel(lang)
      }
      if (selected.length === 0) {
        log.warn(t(lang, 'noProvider'))
        continue appLoop
      }
      toTest = models.filter((m) => selected.includes(m.id))
      step = 'testConfirm'
      continue
    }

    // ---------- 4. Tes akses (opsional) ----------
    if (step === 'testConfirm') {
      const picked = await confirm({
        message: t(lang, 'testModelsConfirm'),
        initialValue: true,
      })
      if (isCancel(picked)) {
        if (isBack(picked)) {
          step = mode === 'custom' ? 'custom' : 'mode'
          continue
        }
        return handleCancel(lang)
      }
      runTest = picked

      const timeoutMs = config.settings.timeout * 1000
      results = []
      if (!runTest) {
        // Lewati tes: pakai semua model terpilih tanpa hit per model.
        for (const m of toTest) {
          results.push({ model: m, result: { ok: true, api: guessApi(provider.baseURL, m.id), skipped: true } })
        }
        log.info(t(lang, 'testSkipped', { count: toTest.length }))
      } else {
        s.start(t(lang, 'checkingModels'))
        for (let i = 0; i < toTest.length; i++) {
          const m = toTest[i]
          const r = await testModel({
            baseURL: provider.baseURL,
            apiKey: provider.apiKey,
            model: m.id,
            timeoutMs,
            lang,
          })
          results.push({ model: m, result: r })
          if (r.ok) s.message(`${m.id} ${pc.green('✓')}`)
          else s.message(`${m.id} ${pc.red('✗')} — ${oneLine(r.message ?? t(lang, 'errUnknown'), 80)}`)
          if (i < toTest.length - 1) await sleep(500)
        }
        s.stop(t(lang, 'checkDone'))
      }

      // ---------- 5. Rekap hasil ----------
      const okModels = results
        .filter((r) => r.result.ok)
        .map((r) => ({ ...r.model, _testResult: r.result, api: r.result.api ?? 'chat' }))
      const deadModels = results.filter((r) => !r.result.ok && r.result.dead)
      const warnModels = results.filter((r) => !r.result.ok && !r.result.dead)

      if (runTest) {
        log.info(
          `${pc.green(t(lang, 'recapOk', { count: okModels.length }))}  ${pc.red(
            t(lang, 'recapDead', { count: deadModels.length }),
          )}  ${pc.yellow(t(lang, 'recapWarn', { count: warnModels.length }))}`,
        )
        if (warnModels.length > 0) {
          log.warn(
            warnModels
              .map((r) => `  ! ${r.model.id} — ${oneLine(r.result.message ?? t(lang, 'errUnknown'), 100)}`)
              .join('\n'),
          )
        }
        if (deadModels.length > 0) {
          log.error(
            deadModels
              .map((r) => `  ✗ ${r.model.id} — ${oneLine(r.result.message ?? t(lang, 'errUnknown'), 100)}`)
              .join('\n'),
          )
        }
      }

      if (okModels.length === 0) {
        log.error(t(lang, 'noWorkingModel'))
        continue appLoop
      }

      // ---------- 6. Urutkan model ----------
      const scored = attachScores(okModels)
      ranked = config.settings.sort === 'name' ? sortByName(scored) : sortByScore(scored)
      showScore = config.settings.sort !== 'name'
      step = 'editConfirm'
      continue
    }

    // ---------- 7. Ranking + edit manual ----------
    if (step === 'editConfirm') {
      const lines = ranked
        .map((m, i) => `  ${i + 1}. ${m.id}${showScore ? ' ' + pc.dim(t(lang, 'scoreLabel', { score: m._score })) : ''}`)
        .join('\n')
      log.message(`${pc.bold(t(lang, 'rankingTitle'))}\n${lines}`)

      const picked = await confirm({
        message: t(lang, 'editOrderConfirm'),
        initialValue: false,
      })
      if (isCancel(picked)) {
        if (isBack(picked)) {
          step = 'testConfirm'
          continue
        }
        return handleCancel(lang)
      }
      if (picked) {
        step = 'reorder'
        continue
      }
      step = 'providerKey'
      continue
    }

    if (step === 'reorder') {
      const reordered = await manualReorder(ranked, lang, config.settings.numbering, showScore)
      if (reordered === BACK) {
        step = 'editConfirm'
        continue
      }
      ranked = reordered
      step = 'providerKey'
      continue
    }

    // ---------- 8. Konfigurasi output ----------
    if (step === 'providerKey') {
      log.message(pc.bold(t(lang, 'configSettingsTitle')))
      const providerKey = await text({
        message: t(lang, 'providerKeyPrompt'),
        initialValue: key || provider.name,
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'required')),
      })
      if (isCancel(providerKey)) {
        if (isBack(providerKey)) {
          step = 'editConfirm'
          continue
        }
        return handleCancel(lang)
      }
      key = providerKey.trim()
      step = 'shortMode'
      continue
    }

    if (step === 'shortMode') {
      const picked = await confirm({
        message: t(lang, 'autoShortConfirm'),
        initialValue: true,
      })
      if (isCancel(picked)) {
        if (isBack(picked)) {
          step = 'providerKey'
          continue
        }
        return handleCancel(lang)
      }
      if (picked) {
        const map = {}
        for (const m of ranked) map[m.id] = m.id.split('/').pop()
        shortNames = map
        step = 'save'
      } else {
        shortNames = null
        step = 'shortNames'
      }
      continue
    }

    if (step === 'shortNames') {
      const map = {}
      let goBack = false
      for (const m of ranked) {
        const short = await text({
          message: t(lang, 'shortNamePrompt', { id: m.id }),
          initialValue: m.id.split('/').pop(),
        })
        if (isCancel(short)) {
          if (isBack(short)) {
            goBack = true
            break
          }
          return handleCancel(lang)
        }
        map[m.id] = (short ?? '').trim() || m.id
      }
      if (goBack) {
        step = 'shortMode'
        continue
      }
      shortNames = map
      step = 'save'
      continue
    }

    // ---------- 9. Preview & simpan ----------
    if (step === 'save') {
      const ordered = ranked.map((m) => ({
        id: m.id,
        shortName: shortNames[m.id],
        vision: m.capabilities.vision,
        api: m.api ?? m._testResult?.api ?? 'chat',
        contextLength: m.contextLength ?? null,
        maxOutput: m.maxOutput ?? null,
      }))

      const isGo = isOpencodeZen(provider.baseURL)
      const useAuthStorage = config.settings.credentialStorage === 'auth'
      const { config: ocConfig, path: ocPath } = readOpencodeConfig(lang)
      const format = detectConfigFormat(ocConfig, ocVersion.major)
      const providerNpm = pickProviderNpm(ordered)
      const modelsBlock =
        format === 'v2'
          ? buildModelsBlockV2(ordered, {
              numbering: config.settings.numbering,
              defaultNpm: providerNpm,
              go: isGo,
            })
          : buildModelsBlock(ordered, {
              numbering: config.settings.numbering,
              defaultNpm: providerNpm,
              go: isGo,
            })
      const providerBlock =
        format === 'v2'
          ? buildProviderBlockV2({
              key,
              npm: providerNpm,
              baseURL: provider.baseURL,
              apiKey: useAuthStorage ? undefined : provider.apiKey,
              models: modelsBlock,
            })
          : buildProviderBlock({
              key,
              npm: providerNpm,
              baseURL: provider.baseURL,
              apiKey: useAuthStorage ? undefined : provider.apiKey,
              models: modelsBlock,
            })
      const authEntry = useAuthStorage && ocVersion.major === 1 ? getAuthEntry(key, lang) : null
      const authConflict = !!(authEntry && authEntry.type !== 'api')

      log.info(t(lang, 'targetConfig', { path: ocPath }))
      if (useAuthStorage) {
        if (ocVersion.major === 2) {
          log.info(t(lang, 'authStorageV2Target'))
        } else {
          log.info(t(lang, 'authStorageTarget', { path: opencodeAuthPath() }))
        }
      } else {
        log.info(t(lang, 'inlineStorageTarget'))
        log.warn(t(lang, 'inlinePlaintextWarn'))
      }
      if (authConflict) log.warn(t(lang, 'authEntryConflict', { key }))

      log.message(pc.bold(t(lang, 'listToWrite')))
      ordered.forEach((m, i) => {
        const prefix = formatNumber(i, config.settings.numbering)
        log.message(`  ${pc.cyan(`${prefix}${m.shortName}`)}  ${pc.dim('← ' + m.id)}`)
      })

      if (isGo) log.info(t(lang, 'variantsHint'))

      const preview = JSON.stringify(providerBlock, null, 2)
      log.message(pc.bold(t(lang, 'previewBlock')))
      log.message(pc.dim(preview))

      const alreadyExists = providerExists(key, lang, format)
      if (alreadyExists) {
        log.warn(t(lang, 'providerExistsWarn', { key }))
      }

      const save = await confirm({
        message: alreadyExists
          ? t(lang, 'replaceConfirm', {
              key,
              oldCount: providerModelCount(key, lang, format),
              newCount: ordered.length,
            })
          : t(lang, 'saveConfirm'),
        initialValue: true,
      })
      if (isCancel(save)) {
        if (isBack(save)) {
          step = 'shortMode'
          continue
        }
        return handleCancel(lang)
      }

      if (save) {
        if (useAuthStorage) {
          if (ocVersion.major === 2) {
            const ws = spinner()
            ws.start(t(lang, 'savingCredential'))
            try {
              await writeV2ApiKey(key, provider.apiKey)
              ws.stop(t(lang, 'savedCredentialV2'))
            } catch (err) {
              ws.stop(t(lang, 'saveCredentialFailed'), 1)
              log.error(err.message ?? t(lang, 'errUnknown'))
              continue
            }
          } else {
            try {
              const authRes = writeAuthApiKey(key, provider.apiKey, lang)
              if (authRes.backupPath) {
                log.info(pc.dim(t(lang, 'authBackupCreated', { path: authRes.backupPath })))
              }
            } catch (err) {
              log.error(err.message ?? t(lang, 'errUnknown'))
              continue
            }
          }
        }
        const { backupPath } = writeOpencodeConfig(key, providerBlock, lang, format)
        if (backupPath) log.info(pc.dim(t(lang, 'backupCreated', { path: backupPath })))

        // Simpan perubahan provider key ke provider tersimpan supaya run
        // berikutnya memakai key yang sama (label menu ikut konsisten).
        if (key !== provider.name) {
          const idx = config.providers.findIndex(
            (p) => p.baseURL === provider.baseURL && p.apiKey === provider.apiKey && p.name === provider.name,
          )
          if (idx >= 0) {
            updateProvider(config, idx, { name: key })
            saveAppConfig(config)
          }
        }

        outro(pc.green(t(lang, 'savedRestart')))
      } else {
        outro(pc.yellow(t(lang, 'saveCancelled')))
      }
      step = 'repeat'
      continue
    }

    // ---------- Akhir proses: tanya apakah ingin mengulang ----------
    if (step === 'repeat') {
      const again = await confirm({
        message: `${t(lang, 'repeatPrompt')} ${pc.dim(`(${t(lang, 'repeatHint')})`)}`,
        initialValue: false,
      })
      if (isCancel(again)) {
        if (isBack(again)) continue appLoop
        return handleCancel(lang)
      }
      if (again) {
        // tampilkan pemisah lalu kembali ke menu utama (appLoop)
        log.message(pc.dim('─'.repeat(40)))
        continue appLoop
      }
      break
    }
  }
  }
}

async function migrateLegacyConfig(lang) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pw = await password({ message: t(lang, 'legacyPasswordPrompt') })
    if (isCancel(pw)) return false
    if (migrateFromPassword(pw)) {
      log.success(t(lang, 'legacyPasswordMigrated'))
      return true
    }
    log.error(t(lang, 'legacyPasswordFailed'))
  }
  return false
}

async function lookupAuthKey(name, lang, ocVersion) {
  if (ocVersion.major === 2) return getV2ApiKey(name)
  return getAuthApiKey(name, lang)
}

async function runUpdateCheck(lang, { manual = false } = {}) {
  const s = spinner()
  s.start(t(lang, 'checkingUpdates'))
  const result = await fetchLatestRelease()
  s.stop(t(lang, 'updateChecked'))

  if (result.ok) {
    if (result.update) {
      log.warn(
        t(lang, 'updateAvailable', {
          version: result.version,
          current: result.current,
          url: result.url,
        }),
      )
    } else if (manual) {
      log.success(t(lang, 'updateUpToDate', { version: result.current }))
    }
    return
  }

  if (!manual) return
  if (result.error === 'http') {
    log.error(t(lang, 'updateCheckFailed', { reason: `HTTP ${result.status}` }))
  } else {
    const key = {
      norelease: 'updateNoRelease',
      ratelimit: 'updateRateLimited',
      badresponse: 'updateBadResponse',
      timeout: 'updateTimeout',
      network: 'updateNetwork',
    }[result.error]
    log.error(key ? t(lang, key) : t(lang, 'updateCheckFailed', { reason: result.error }))
  }
}

async function addNewProvider(config, lang, ocVersion) {
  // ESC = kembali (keluar dari tambah provider), Ctrl+C = keluar aplikasi.
  let step = 'url'
  let baseURL = ''
  let apiKey = ''
  let name = ''
  let authKey = null

  while (true) {
    if (step === 'url') {
      const value = await text({
        message: t(lang, 'baseUrlPrompt'),
        placeholder: t(lang, 'baseUrlPlaceholder'),
        initialValue: baseURL || undefined,
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'baseUrlRequired')),
      })
      if (isCancel(value)) {
        if (isBack(value)) return BACK
        return handleCancel(lang)
      }
      baseURL = value.trim()
      step = 'name'
      continue
    }

    if (step === 'name') {
      const value = await text({
        message: t(lang, 'providerNamePrompt'),
        placeholder: t(lang, 'providerNamePlaceholder'),
        initialValue: name || undefined,
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'providerNameRequired')),
      })
      if (isCancel(value)) {
        if (isBack(value)) {
          step = 'url'
          continue
        }
        return handleCancel(lang)
      }
      name = value.trim()
      authKey = await lookupAuthKey(name, lang, ocVersion)
      step = authKey ? 'authImport' : 'key'
      continue
    }

    if (step === 'authImport') {
      const use = await confirm({
        message: t(lang, 'useAuthKeyConfirm', { name }),
        initialValue: true,
      })
      if (isCancel(use)) {
        if (isBack(use)) {
          step = 'name'
          continue
        }
        return handleCancel(lang)
      }
      if (use) {
        apiKey = authKey
        step = 'save'
      } else {
        step = 'key'
      }
      continue
    }

    if (step === 'key') {
      const value = await password({
        message: t(lang, 'apiKeyPrompt'),
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'apiKeyRequired')),
      })
      if (isCancel(value)) {
        if (isBack(value)) {
          step = authKey ? 'authImport' : 'name'
          continue
        }
        return handleCancel(lang)
      }
      apiKey = value.trim()
      step = 'save'
      continue
    }

    if (step === 'save') {
      const provider = { name, baseURL, apiKey }
      upsertProvider(config, provider)
      saveAppConfig(config)
      return provider
    }
  }
}

async function manageProviders(lang, ocVersion) {
  let config = loadAppConfig()
  while (config.providers.length > 0) {
    const options = config.providers.map((p, i) => ({
      value: `edit:${i}`,
      label: `${p.name} — ${p.baseURL}`,
    }))
    options.push({ value: 'done', label: pc.green(t(lang, 'back')) })

    const pick = await select({
      message: t(lang, 'managePick'),
      options,
    })
    if (isCancel(pick)) {
      // ESC = kembali ke menu utama, Ctrl+C = keluar.
      if (isBack(pick)) return
      return handleCancel(lang)
    }
    if (pick === 'done') break

    const idx = Number(pick.split(':')[1])
    const action = await select({
      message: t(lang, 'manageFor', { name: config.providers[idx].name }),
      options: [
        { value: 'rename', label: t(lang, 'rename') },
        { value: 'url', label: t(lang, 'editUrl') },
        { value: 'apikey', label: t(lang, 'editApiKey') },
        { value: 'importAuth', label: t(lang, 'importAuthKey') },
        { value: 'delete', label: pc.red(t(lang, 'deleteProvider')) },
        { value: 'back', label: pc.green(t(lang, 'back')) },
      ],
    })
    if (isCancel(action)) {
      // ESC = kembali ke daftar provider, Ctrl+C = keluar.
      if (isBack(action)) continue
      return handleCancel(lang)
    }

    if (action === 'back') continue

    if (action === 'rename') {
      const name = await text({
        message: t(lang, 'newName'),
        initialValue: config.providers[idx].name,
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'providerNameRequired')),
      })
      if (isCancel(name)) {
        if (isBack(name)) continue
        return handleCancel(lang)
      }
      const oldName = config.providers[idx].name
      const newName = name.trim()
      updateProvider(config, idx, { name: newName })
      saveAppConfig(config)
      log.success(t(lang, 'renamedTo', { name: newName }))
      if (ocVersion.major === 1 && oldName !== newName && getAuthApiKey(oldName, lang)) {
        const move = await confirm({
          message: t(lang, 'renameAuthConfirm', { old: oldName, new: newName }),
          initialValue: false,
        })
        if (isCancel(move)) {
          if (isBack(move)) continue
          return handleCancel(lang)
        }
        if (move) {
          try {
            if (renameAuthKey(oldName, newName, lang)) {
              log.success(t(lang, 'authRenamed', { name: newName }))
            } else {
              log.warn(t(lang, 'authRenameSkipped', { name: newName }))
            }
          } catch (err) {
            log.error(err.message ?? t(lang, 'errUnknown'))
          }
        }
      }
    } else if (action === 'url') {
      const url = await text({
        message: t(lang, 'newUrl'),
        initialValue: config.providers[idx].baseURL,
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'baseUrlRequired')),
      })
      if (isCancel(url)) {
        if (isBack(url)) continue
        return handleCancel(lang)
      }
      updateProvider(config, idx, { baseURL: url.trim() })
      saveAppConfig(config)
      log.success(t(lang, 'urlUpdated'))
    } else if (action === 'apikey') {
      const key = await password({
        message: t(lang, 'newApiKey'),
        validate: (v) => (v && v.trim() ? undefined : t(lang, 'apiKeyRequired')),
      })
      if (isCancel(key)) {
        if (isBack(key)) continue
        return handleCancel(lang)
      }
      updateProvider(config, idx, { apiKey: key.trim() })
      saveAppConfig(config)
      log.success(t(lang, 'apiKeyUpdated'))
    } else if (action === 'importAuth') {
      const name = config.providers[idx].name
      const imported = await lookupAuthKey(name, lang, ocVersion)
      if (!imported) {
        log.warn(t(lang, 'authKeyNotFound', { name }))
      } else {
        updateProvider(config, idx, { apiKey: imported })
        saveAppConfig(config)
        log.success(t(lang, 'authKeyImported'))
      }
    } else if (action === 'delete') {
      const ok = await confirm({
        message: t(lang, 'deleteConfirm', { name: config.providers[idx].name }),
        initialValue: false,
      })
      if (isCancel(ok)) {
        if (isBack(ok)) continue
        return handleCancel(lang)
      }
      if (ok) {
        deleteProvider(config, idx)
        saveAppConfig(config)
        log.success(t(lang, 'providerDeleted'))
      }
    }
    config = loadAppConfig()
  }
}

async function manualReorder(models, lang, numbering, showScore = true) {
  const list = [...models]
  while (true) {
    {
      const lines = list
        .map((m, i) => `  ${i + 1}. ${m.id}${showScore ? ' ' + pc.dim(t(lang, 'scoreLabel', { score: m._score })) : ''}`)
        .join('\n')
      log.message(`${pc.bold(t(lang, 'currentOrder'))}\n${lines}`)
    }

    const action = await select({
      message: t(lang, 'pickToMove'),
      options: [
        ...list.map((m, i) => ({ value: `move:${i}`, label: t(lang, 'moveLabel', { id: m.id }) })),
        { value: 'done', label: pc.green(t(lang, 'doneContinue')) },
      ],
    })
    if (isCancel(action)) {
      // ESC = kembali ke pertanyaan edit manual, Ctrl+C = keluar.
      if (isBack(action)) return BACK
      return handleCancel(lang)
    }
    if (action === 'done') break

    const idx = Number(action.split(':')[1])
    const target = await text({
      message: t(lang, 'moveToPosition', { id: list[idx].id, len: list.length }),
      validate: (v) => {
        const n = Number(v)
        if (!Number.isInteger(n) || n < 1 || n > list.length) return t(lang, 'positionValidation', { len: list.length })
        return undefined
      },
    })
    if (isCancel(target)) {
      // ESC = kembali ke daftar pilihan, Ctrl+C = keluar.
      if (isBack(target)) continue
      return handleCancel(lang)
    }

    const pos = Number(target) - 1
    const [item] = list.splice(idx, 1)
    list.splice(pos, 0, item)
  }
  return list
}

function handleCancel(lang = 'en') {
  cancel(t(lang, 'cancelled'))
  process.exit(0)
}

main().catch((err) => {
  // try to use saved language for error message
  let lang = 'en'
  try {
    lang = loadAppConfig().settings.language
  } catch {}
  cancel(err.message ?? t(lang, 'errorOccurred'))
  process.exit(1)
})
