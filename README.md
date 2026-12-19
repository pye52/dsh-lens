# dsh-lens

English | [简体中文](./README.zh-CN.md)

An interactive A2UI generative UI plugin for DeepSeek Harness (`dsh`) web sessions.

## Overview

`dsh-lens` is a Cordis plugin for DeepSeek Harness web sessions that renders structured, interactive UI surfaces—such as tables, charts, forms, cards, and checklists—alongside conversation messages.

- **Interactive A2UI Surfaces**: Renders structured components directly inside web chat turns.
- **Cross-Turn Updates**: Updates existing UI surfaces in place across follow-up turns.
- **Separate UI Instructions**: Keeps UI requirements out of the main model’s context so it can focus on the task.
- **Dual Renderers**: Ships with an official A2UI Shadow DOM renderer (`official-shadow`) and a built-in lightweight React renderer (`native-light`).
- **Graceful Fallback**: Preserves original text responses whenever UI rendering is unavailable or times out.
- **Bilingual UI**: Built-in English and Simplified Chinese localization for client UI chrome.

## Purpose & Use Cases

- Presenting structured outputs (tables, metrics, comparisons, charts) in chat without walls of text.
- Collecting structured user input inside conversations via lightweight forms, selectors, and checklists.
- Iteratively refining cards and dashboards across multi-turn conversations.
- Extending the DeepSeek Harness web interface as a self-contained plugin without modifying host core code.

## Architecture

```mermaid
flowchart LR
  Host["DeepSeek Harness Host"] --> Runtime["Runtime Plugin (src/runtime)\nCordis + UI Sidecar + Session Store"]
  Runtime --> Shared["Shared Protocol (src/shared)\nA2UI Types + Zod Schema + Reducer"]
  Shared --> Client["Web Client (src/client)\nReact 19 Mount + Dual Renderers"]
```

- **`src/runtime`**: Node.js Cordis plugin that integrates with DeepSeek Harness agent, session, and LLM services, coordinates sidecar UI generation, and persists plugin UI records in the session store.
- **`src/shared`**: Shared TypeScript contracts, Zod schema validation for A2UI messages, and surface state reducer used by both runtime and client.
- **`src/client`**: React 19 browser bundle injected into the DeepSeek Harness web UI, supporting `official-shadow` (backed by `@a2ui/react` and `@a2ui/web_core`, built as `dist/client.official.js`) and `native-light`.

**Tech Stack**: TypeScript, Cordis, React 19, A2UI (`@a2ui/react`, `@a2ui/web_core`), Zod, tsdown, Vitest.

## Installation

From the directory containing the plugin package, run:

```sh
dsh plugin --profile web add "file:$PWD/dsh-lens-0.1.0.tgz"
dsh web
```

## Configuration

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Enable or disable the plugin. |
| `generationEnabled` | `boolean` | `true` | Allow new visual replies. Turn this off in General → Display to stop new Lens requests while keeping existing cards visible. |
| `renderer` | `"official-shadow" \| "native-light"` | `"official-shadow"` | Choose between the official A2UI Shadow DOM renderer and the built-in lightweight renderer. |
| `fallbackTimeoutMs` | `number` | `120000` | Timeout in milliseconds from the start of the UI model request. A timeout restores the original reply. |
| `sidecarProvider` | `string` | — | Optional LLM provider override for UI sidecar generation (defaults to the active session provider). |
| `sidecarModel` | `string` | — | Optional LLM model override for UI sidecar generation (supports `"model"` or `"provider/model"`). |

For local development configuration, see [cordis.example.yml](./cordis.example.yml) and launch with:

```sh
dsh web --patch "$PWD/cordis.example.yml"
```

## Development

Requires Node.js `^24.22.3 || >=26.13.1` and `pnpm`:

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run build
pnpm pack
```

### Repository Layout

```text
.
├── src/
│   ├── runtime/       # Cordis runtime plugin and UI sidecar
│   ├── shared/        # A2UI types, Zod schemas, and state reducer
│   └── client/        # React 19 web client and renderers
├── tests/             # Vitest test suites
├── cordis.patch.yml   # Default Cordis bundle patch
└── cordis.example.yml # Example local debug configuration
```

## License

[MIT](./LICENSE)
