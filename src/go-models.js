// Snapshot metadata model OpenCode Go dari models.dev (provider "opencode-go").
// Dipakai agar OpenCode otomatis membuat model variants (reasoning + limit.output).
// Sumber: https://models.dev/api.json — regenerasi dengan `npm run sync:models`.

export const GO_MODEL_FALLBACK = {
  context: 131072,
  output: 8192,
  reasoning: true,
  reasoningConfig: { supported: true, effort: ["low", "medium", "high"] },
  input: ["text"],
}

export const GO_MODEL_META = {
  "beam-contributor": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text"] },
  "beam-free": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text"] },
  "cat-jam-free": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text"] },
  "claude-haiku-5-5": { context: 1000000, output: 128000, reasoning: true, reasoningConfig: {"toggle":true,"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","pdf"] },
  "crouton-alpha-free": { context: 1048576, output: 270000, reasoning: true, reasoningConfig: {"effort":["minimal","low","medium","high","xhigh","max"]}, input: ["text","image","video","pdf"] },
  "deepseek-v4-pro": { context: 1000000, output: 384000, reasoning: true, reasoningConfig: {"effort":["high","max"]}, input: ["text"] },
  "deepseek-v4.1-flash": { context: 1000000, output: 384000, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image"] },
  "deepseek-v4.1-flash-fast": { context: 1000000, output: 384000, reasoning: true, reasoningConfig: {"toggle":true,"effort":["low","high","max"]}, input: ["text","image"] },
  "gemini-4-argon": { context: 1048576, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","video","audio","pdf"] },
  "gemini-4-argon-contributor": { context: 1048576, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","video","audio","pdf"] },
  "glm-5.2": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"effort":["high","max"]}, input: ["text"] },
  "glm-5.3": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text"] },
  "glm-5.3-fast": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text"] },
  "glm-5.3-flash": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","video"] },
  "glm-5.4": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","pdf"] },
  "gpt-5.6-luna": { context: 1050000, output: 128000, reasoning: true, reasoningConfig: {"effort":["none","low","medium","high","xhigh","max"]}, input: ["text","image","pdf"] },
  "gpt-6-luna": { context: 1050000, output: 128000, reasoning: true, reasoningConfig: {"effort":["none","low","medium","high","xhigh","max"]}, input: ["text","image","pdf"] },
  "grok-4.7": { context: 500000, output: 500000, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh"]}, input: ["text","image"] },
  "hungerg-free": { context: 1000000, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","video"] },
  "hy3": { context: 256000, output: 128000, reasoning: true, reasoningConfig: {"effort":["none","low","high"]}, input: ["text"] },
  "hy4": { context: 1048576, output: 65536, reasoning: true, reasoningConfig: {"effort":["none","high"]}, input: ["text","image"] },
  "hy4-flash": { context: 1048576, output: 65536, reasoning: true, reasoningConfig: {"effort":["none","high"]}, input: ["text","image"] },
  "hy4-preview": { context: 1048576, output: 65536, reasoning: true, reasoningConfig: {"effort":["none","high"]}, input: ["text"] },
  "iceman-contributor-free": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text"] },
  "kimi-k3": { context: 1048576, output: 1048576, reasoning: true, reasoningConfig: {"effort":["max"]}, input: ["text","image","video"] },
  "kimi-k3.1-pro": { context: 1048576, output: 1048576, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","video"] },
  "kimi-k3.1-pro-fast": { context: 1048576, output: 1048576, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","video"] },
  "kimi-k3.2-flash": { context: 1048576, output: 1048576, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","video"] },
  "longcat-2.0": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"toggle":true}, input: ["text"] },
  "longcat-2.5": { context: 1000000, output: 262144, reasoning: true, reasoningConfig: {"toggle":true}, input: ["text","image"] },
  "longcat-2.5-free": { context: 1000000, output: 262144, reasoning: true, reasoningConfig: {"toggle":true}, input: ["text","image"] },
  "longcat-2.5-preview-free": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"toggle":true}, input: ["text","image"] },
  "mimo-v2.5": { context: 1000000, output: 128000, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","audio","video"] },
  "mimo-v2.5-pro": { context: 1048576, output: 128000, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text"] },
  "mimo-v2.6-flash": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","audio","video"] },
  "mimo-v2.6-pro": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","audio","video"] },
  "minimax-m2.7": { context: 204800, output: 131072, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text"] },
  "minimax-m3": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"toggle":true}, input: ["text","image","video"] },
  "minimax-m3.1-flash": { context: 1000000, output: 524288, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","video"] },
  "minimax-m3.1-flash-free": { context: 1000000, output: 524288, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","video"] },
  "minimax-m4": { context: 1000000, output: 262144, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","video"] },
  "muse-ember-1.1": { context: 1048576, output: 270000, reasoning: true, reasoningConfig: {"effort":["minimal","low","medium","high","xhigh","max"]}, input: ["text","image","video","pdf"] },
  "muse-ember-1.1-free": { context: 1048576, output: 270000, reasoning: true, reasoningConfig: {"effort":["minimal","low","medium","high","xhigh","max"]}, input: ["text","image","video","pdf"] },
  "muse-spark-1.2-contributor": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["minimal","low","medium","high","xhigh"]}, input: ["text","image","video","pdf","audio"] },
  "muse-spark-1.3-contributor": { context: 1048576, output: 131072, reasoning: true, reasoningConfig: {"effort":["minimal","low","medium","high","xhigh"]}, input: ["text","image","video","pdf","audio"] },
  "qwen3.7-plus": { context: 1000000, output: 65536, reasoning: true, reasoningConfig: {"toggle":true,"budget":{"max":262144}}, input: ["text","image","video"] },
  "qwen3.8-flash": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"toggle":true,"effort":["low","medium","xhigh"]}, input: ["text","image","video"] },
  "qwen3.8-max": { context: 1000000, output: 131072, reasoning: true, reasoningConfig: {"toggle":true,"effort":["low","medium","xhigh"],"budget":{"max":262144}}, input: ["text","image","video"] },
  "qwen4-max": { context: 1000000, output: 262144, reasoning: true, reasoningConfig: {"toggle":true,"effort":["low","high","xhigh"],"budget":{"max":262144}}, input: ["text","image","video"] },
  "space-bunny": { context: 1048576, output: 524288, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","video"] },
  "step-5": { context: 1000000, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high","xhigh","max"]}, input: ["text","image","video"] },
  "step-5-preview": { context: 1000000, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","video"] },
  "step-5-preview-free": { context: 1000000, output: 65536, reasoning: true, reasoningConfig: {"effort":["low","medium","high"]}, input: ["text","image","video"] },
  "subq-savant-1.4": { context: 4194304, output: 4194304, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","pdf"] },
  "subq-savant-1.4-free": { context: 4194304, output: 4194304, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","pdf"] },
  "subq-savant-1.5": { context: 4194304, output: 4194304, reasoning: true, reasoningConfig: {"effort":["low","high","max"]}, input: ["text","image","pdf"] },
}

export function getGoModelMeta(id) {
  const meta = GO_MODEL_META[id]
  if (!meta) return GO_MODEL_FALLBACK
  return {
    context: meta.context ?? GO_MODEL_FALLBACK.context,
    output: meta.output ?? GO_MODEL_FALLBACK.output,
    reasoning: meta.reasoning !== false,
    reasoningConfig: meta.reasoningConfig ?? GO_MODEL_FALLBACK.reasoningConfig,
    input: Array.isArray(meta.input) && meta.input.length > 0 ? meta.input : GO_MODEL_FALLBACK.input,
  }
}
