import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const directory = new URL('../public/icons/', import.meta.url)
await mkdir(directory, { recursive: true })
const logo = new URL('../src/assets/logo.png', import.meta.url)
for (const size of [180, 192, 512]) {
  const inset = Math.round(size * 0.15)
  const mark = await sharp(fileURLToPath(logo))
    .resize(size - inset * 2, size - inset * 2, { fit: 'inside' }).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: '#350956' } })
    .composite([{ input: mark, gravity: 'centre' }]).png()
    .toFile(fileURLToPath(new URL(`icon-${size}.png`, directory)))
}
console.log('Ícones PWA gerados a partir do logo existente.')
