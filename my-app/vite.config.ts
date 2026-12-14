import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

function offlineWorker(): Plugin {
  let root: string
  return {
    name: 'sella-offline-worker',
    apply: 'build',
    configResolved(config) { root = config.root },
    generateBundle(_options, bundle) {
      const template = readFileSync(resolve(root, 'pwa/sw.js'), 'utf8')
      const hash = createHash('sha256').update(template)
      for (const name of Object.keys(bundle).sort()) {
        const file = bundle[name]
        hash.update(name).update(file.type === 'chunk' ? file.code : file.source)
      }
      for (const name of ['offline.html', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/dm-sans-latin.woff2']) hash.update(readFileSync(resolve(root, 'public', name)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: template.replace('__SELLA_VERSION__', hash.digest('hex').slice(0, 16)) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineWorker()],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:5153', changeOrigin: false } } },
})
