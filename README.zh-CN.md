# dsh-lens

[English](./README.md) | 简体中文

面向 DeepSeek Harness（`dsh`）Web 会话的交互式 A2UI 生成式界面插件。

## 概览

`dsh-lens` 是一个基于 Cordis 的 DeepSeek Harness Web 会话插件，可在对话消息旁渲染表格、图表、表单、卡片和清单等结构化交互界面。

- **交互式 A2UI 界面**：直接在 Web 对话轮次中渲染结构化交互组件。
- **跨轮次原地更新**：在后续追问与交互中，直接更新原消息中的已有界面卡片。
- **独立界面指示**：将界面生成要求与业务指令分离，避免额外占用主模型上下文。
- **双渲染器支持**：内置官方 A2UI Shadow DOM 渲染器（`official-shadow`）与轻量级 React 渲染器（`native-light`）。
- **优雅降级**：当界面渲染不可用或超时时，保留并展示原始文本回复。
- **双语界面**：客户端界面框架内置英文与简体中文支持。

## 用途与适用场景

- 在对话中以表格、指标卡、对比视图与图表等形式呈现结构化结果，避免大段纯文本堆砌。
- 通过轻量表单、选择器与清单，在会话内收集结构化用户输入。
- 在多轮对话中对卡片和看板内容进行持续迭代与微调。
- 以独立插件形态扩展 DeepSeek Harness Web 界面，无需修改宿主核心代码。

## 交付和显示

插件在主模型选择工具前注入可视化说明。表格、搜索和排序优先在消息中展示。确实需要网页、文件或源码时，请明确说明交付格式。主模型只提供可单独阅读的答案、数据和交互要求，辅助模型按[技能规范](./skills/dsh-lens/SKILL.md)生成 A2UI。两者可以使用同一个模型。

主模型先确定交付方式，再匹配技能。搜索、排序、表单等组件名称本身不会让任务成为网页开发。需要抓取在线数据时，仍可使用浏览器获取数据，再由 Lens 在消息中展示结果。用户明确要求制作独立网页、修改前端项目或交付文件时，按要求选择工具。

缺少数据时应先询问，示例数据需要用户同意并明确标注。如果原生界面只能满足部分要求，应说明限制。关键功能缺失时，先征求用户意见再改用独立网页。这些规则通过提示词引导模型，不会拦截工具调用。

最终回复可用 `<!--ui:table-->` 等标记开头，支持 `table`、`chart`、`form`、`cards`、`checklist` 和 `auto`。桌面端等待带标记的界面时显示骨架屏。转换失败或超时会恢复原文。原始消息始终留在会话中。

流式输出时优先识别开头的标记。最终回复提交时，也会识别正文中独占一行的标记，跳过反引号或波浪号围成的代码块。显式 `<lens>...</lens>` 指令仍可触发生成。主模型负责理解纯文本、源码等交付要求。没有标记或指令时，表格、标题和图片均保留原样，不调用辅助模型。

表格搜索和数值求和在本地进行，不提供筛选后的加权平均。跨端展示取决于客户端支持的组件。

## 技术架构

```mermaid
flowchart LR
  Host["DeepSeek Harness 宿主"] --> Runtime["运行时插件 (src/runtime)\nCordis + UI Sidecar + Session Store"]
  Runtime --> Shared["共享协议层 (src/shared)\nA2UI 类型 + Zod 校验 + 状态归约"]
  Shared --> Client["Web 客户端 (src/client)\nReact 19 挂载 + 双渲染器"]
```

- **`src/runtime`**：Node.js 端 Cordis 插件，接入 DeepSeek Harness 的 Agent、会话与 LLM 服务，协调 Sidecar 界面生成，并将插件界面记录持久化至 Session Store。
- **`src/shared`**：运行时与客户端共用的 TypeScript 契约、A2UI 消息 Zod Schema 校验以及界面状态 Reducer。
- **`src/client`**：注入 DeepSeek Harness Web 界面的 React 19 浏览器产物，支持 `official-shadow`（基于 `@a2ui/react` 与 `@a2ui/web_core`，独立打包为 `dist/client.official.js`）和 `native-light` 两种渲染器。

**技术栈**：TypeScript、Cordis、React 19、A2UI（`@a2ui/react`、`@a2ui/web_core`）、Zod、tsdown、Vitest。

## 安装

在包含插件包的目录中运行：

```sh
dsh plugin --profile web add "file:$PWD/dsh-lens-0.1.0.tgz"
dsh web
```

## 配置

| 配置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | 启用或禁用插件。 |
| `generationEnabled` | `boolean` | `true` | 允许生成新的图文回复。在「通用设置 → 显示」中关闭后，不再发起新的 Lens 请求，已有卡片仍可查看。 |
| `promptMode` | `minimal`、`full`、`strict`、`off` | `full` | 精简、标准、积极或关闭主模型提示。关闭提示后，显式指令和有效标记仍可触发转换。 |
| `skillMode` | `full`、`compact` | `full` | 辅助模型按场景加载参考文档，或只加载精简技能与公共协议。 |
| `customPrompt` | `string` | 空 | 启用提示时追加的个人偏好，最多 1,200 个字符。 |
| `renderer` | `"official-shadow" \| "native-light"` | `"official-shadow"` | 在官方 A2UI Shadow DOM 渲染器与内置轻量渲染器之间切换。 |
| `fallbackTimeoutMs` | `number` | `120000` | 从界面模型发起请求时计时（毫秒），超时后恢复原文。 |
| `sidecarProvider` | `string` | — | 可选，覆盖用于 UI Sidecar 生成的 LLM Provider（默认继承当前会话 Provider）。 |
| `sidecarModel` | `string` | — | 可选，覆盖用于 UI Sidecar 生成的 LLM 模型（支持 `"model"` 或 `"provider/model"`）。 |

界面生成、更新和修复重试按辅助模型支持的档位选择推理强度，依次优先使用 `medium`、`low`、主模型同档。仅更新界面时以当前会话选择为准。没有匹配档位时使用辅助模型默认设置。

独立 DSH 可在「通用设置 → 显示」调整提示强度和技能规格。WebCross 内嵌模式仅提供「图文增强」开关，默认开启，由主模型判断展示方式。关闭后停止提示词注入和新界面请求，不删除历史卡片。

本地调试配置示例见 [cordis.example.yml](./cordis.example.yml)，可使用以下命令启动：

```sh
dsh web --patch "$PWD/cordis.example.yml"
```

## 开发

需要 Node.js `^24.22.3 || >=26.13.1` 与 `pnpm`：

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run build
pnpm pack
```

### 目录结构

```text
.
├── src/
│   ├── runtime/       # Cordis 运行时插件与 UI Sidecar
│   ├── shared/        # A2UI 类型定义、Zod 校验与状态 Reducer
│   └── client/        # React 19 Web 客户端与渲染器
├── skills/dsh-lens/  # 辅助模型技能、组件参考及示例
├── tests/             # Vitest 测试套件
├── cordis.patch.yml   # 默认 Cordis 挂载补丁配置
└── cordis.example.yml # 本地调试配置示例
```

## 开源协议

[MIT](./LICENSE)
