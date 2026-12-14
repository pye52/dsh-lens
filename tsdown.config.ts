import { defineConfig, type UserConfig } from 'tsdown'

function browserEntry(entry: string, chunk?: string): UserConfig {
  const file = chunk ?? 'client.js'
  const registration = chunk ? `chunk: "${chunk}",` : ''
  return {
    name: `dsh-lens/${file}`,
    entry: [entry],
    outDir: 'dist',
    format: ['cjs'],
    platform: 'browser',
    target: 'es2022',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: !chunk,
    minify: !!chunk,
    plugins: [{
      name: 'lens-shadow-styles',
      transform(code, id) {
        if (!id.endsWith('/universal/basic_catalog/styles/default.js')) return
        // Limit style injection to the supplied root because the upstream helper also targets the page.
        const scoped = code.replace(/const docSheets = .*?;/, 'const docSheets = null;')
        if (scoped === code) this.error('未找到官方样式注入位置，请检查当前依赖版本')
        return scoped
      },
    }],
    define: {
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    },
    deps: {
      neverBundle: [/^react(?:-dom)?(?:\/|$)/, /^@deepseek-ai\//],
    },
    outputOptions: {
      entryFileNames: file,
      banner: `window.__ModuleLoader__.load({ id: "dsh-lens", ${registration} factory: (require) => {`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
      footer: 'return module.exports; } });',
    },
  }
}

export default defineConfig([
  {
    name: 'dsh-lens/runtime',
    entry: {
      'runtime/index': 'src/runtime/index.ts',
      'shared/index': 'src/shared/index.ts',
    },
    outDir: 'dist',
    format: ['esm'],
    platform: 'node',
    target: 'es2022',
    fixedExtension: false,
    dts: false,
    clean: true,
    sourcemap: true,
    deps: { neverBundle: [/^@deepseek-ai\//, /^node:/] },
  },
  browserEntry('src/client/index.ts'),
  browserEntry('src/client/official-adapter.tsx', 'client.official.js'),
])
