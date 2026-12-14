import { access, cp, mkdir } from 'node:fs/promises'

const source = new URL('../dist/', import.meta.url)
const destination = new URL('../../public/', import.meta.url)
for (const file of ['index.html', 'sw.js', 'manifest.webmanifest', 'offline.html']) await access(new URL(file, source))
await mkdir(destination, { recursive: true })
await cp(source, destination, { recursive: true })
console.log('Interface e arquivos PWA preparados para a CDN da Vercel.')
