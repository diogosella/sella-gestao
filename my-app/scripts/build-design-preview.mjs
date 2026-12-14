import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const appDir = fileURLToPath(new URL('..', import.meta.url))
const designDir = resolve(appDir, 'preview')
const read = path => readFile(path, 'utf8')
const result = await build({
  entryPoints: [resolve(appDir, 'scripts/design-preview.jsx')], bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', write: false, minify: true, legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, loader: { '.png': 'dataurl' },
  plugins: [{ name: 'isolated-preview-api', setup(builder) {
    builder.onLoad({ filter: /[\\/]src[\\/]lib[\\/]api\.ts$/ }, () => ({ contents: "export async function createMember(data){window.dispatchEvent(new CustomEvent('sella-preview:create',{detail:Object.fromEntries(data.entries())}));}", loader: 'js' }))
  } }],
})
let css = await read(resolve(appDir, 'src/styles/design-system.css'))
for (const name of ['dm-sans-latin-ext.woff2', 'dm-sans-latin.woff2']) {
  const font = (await readFile(resolve(appDir, 'src/assets/fonts', name))).toString('base64')
  css = css.replace('../assets/fonts/' + name, 'data:font/woff2;base64,' + font)
}
for (const file of ['node_modules/react-big-calendar/lib/css/react-big-calendar.css', 'node_modules/react-big-calendar/lib/addons/dragAndDrop/styles.css', 'src/index.css', 'src/styles/glass.css']) css += '\n' + await read(resolve(appDir, file))
css += '\n.demo-disclaimer{margin:14px 24px -10px;text-align:center;color:#555361;font-size:12px}.preview-guide{max-width:1500px;margin:24px auto;padding:24px;color:var(--color-text-primary)}.preview-guide>h2{font-size:26px}.preview-guide>p{margin-top:12px}.preview-guide>h3{margin:28px 0 16px;font-size:18px}.guide-swatches{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.guide-swatch{background:white;border-radius:16px;overflow:hidden;display:flex;flex-direction:column}.guide-swatch>span{height:48px}.guide-swatch strong{padding:10px 12px 0;font-size:12px}.guide-swatch code{padding:2px 12px 12px;color:var(--color-text-secondary)}.guide-types{display:grid;gap:12px}.guide-types>div{display:flex;align-items:baseline;gap:24px}.guide-types code{width:45px;flex-shrink:0}.guide-types span{min-width:0;overflow-wrap:anywhere}.guide-spacing{display:flex;flex-wrap:wrap;gap:20px;align-items:flex-end}.guide-spacing>div{display:flex;flex-direction:column;align-items:center;gap:6px}.guide-spacing span{height:24px;min-width:4px;border-radius:8px;background:var(--color-primary)}.guide-components{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}.guide-components>.surface{padding:20px}.guide-buttons{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.guide-footnote{color:var(--color-text-secondary);font-size:12px;padding:24px 0}'
css = css.replace(/\/\*# sourceMappingURL=[\s\S]*?\*\//g, '')
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
if (script.includes('http://localhost:5153')) throw new Error('A prévia não pode acessar a API real.')
await mkdir(designDir, { recursive: true })
await writeFile(resolve(designDir, 'design-system-preview.html'), '<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sella Light · Prévia</title><style>' + css + '</style></head><body><div id="preview-root"></div><script>' + script + '</script></body></html>')
console.log('Prévia independente atualizada com os componentes reais, fontes incorporadas e API isolada.')
