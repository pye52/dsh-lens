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

## Delivery and display

Lens injects delivery guidance before tool selection. For in-chat reports, the main model supplies readable facts and interaction requirements. A sidecar uses the [skill guide](./skills/dsh-lens/SKILL.md) to generate A2UI. Ask explicitly for a standalone page, file or source code when needed.

The main model chooses the deliverable before matching skills. Search, sorting and form controls alone do not imply web development. A browser can still gather data for an inline report. Explicit requests for standalone pages, frontend edits or files retain their normal tool workflows.

Ask for missing data and label any agreed examples. Explain gaps in partial results. If a required feature is unavailable, ask before switching to a standalone page. This guidance does not block tools at runtime.

Final answers can begin with a marker such as `<!--ui:table-->`. Supported hints are `table`, `chart`, `form`, `cards`, `checklist` and `auto`. The desktop client shows a skeleton for marked replies. Failure or timeout restores the original answer. The transcript retains the source.

A leading marker triggers detection during streaming. When the reply is committed, Lens also accepts a marker on its own line outside fenced code blocks. Explicit `<lens>...</lens>` instructions still trigger generation. The main model interprets literal-output requests. Unmarked tables, headings and images alone never invoke the sidecar.

Native table search and sums do not provide filtered weighted averages. Client capabilities can differ.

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
| `promptMode` | `minimal`, `full`, `strict`, `off` | `full` | Main model guidance. Turning it off still allows explicit instructions and valid markers. |
| `skillMode` | `full`, `compact` | `full` | Load hint-specific sidecar references or just the compact guide and common protocol. |
| `customPrompt` | `string` | Empty | Append up to 1,200 characters of preferences when guidance is enabled. |
| `renderer` | `"official-shadow" \| "native-light"` | `"official-shadow"` | Choose between the official A2UI Shadow DOM renderer and the built-in lightweight renderer. |
| `fallbackTimeoutMs` | `number` | `120000` | Timeout in milliseconds from the start of the UI model request. A timeout restores the original reply. |
| `sidecarProvider` | `string` | — | Optional LLM provider override for UI sidecar generation (defaults to the active session provider). |
| `sidecarModel` | `string` | — | Optional LLM model override for UI sidecar generation (supports `"model"` or `"provider/model"`). |

UI generation, updates and repair retries prefer `medium`, then `low`, then the main request’s reasoning effort. UI-only updates use the current session selection for that last choice. If none match, the sidecar model uses its default.

Standalone DSH exposes guidance and skill settings under General → Display. Embedded WebCross has one switch. When enabled, the main model chooses when to request a view. Disabled stops guidance and new UI requests while keeping previous cards.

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
├── skills/dsh-lens/  # Sidecar guides, references and examples
├── tests/             # Vitest test suites
├── cordis.patch.yml   # Default Cordis bundle patch
└── cordis.example.yml # Example local debug configuration
```

## License

[MIT](./LICENSE)
