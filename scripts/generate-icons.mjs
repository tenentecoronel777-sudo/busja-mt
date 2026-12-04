import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const svg = await readFile('web/public/icons/icon.svg')
const output = 'web/public/icons'

await sharp(svg).resize(192, 192).png().toFile(`${output}/icon-192.png`)
await sharp(svg).resize(512, 512).png().toFile(`${output}/icon-512.png`)

const inner = await sharp(svg).resize(384, 384).png().toBuffer()
await sharp({
  create: { width: 512, height: 512, channels: 4, background: '#03a2ef' }
})
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(`${output}/icon-maskable-512.png`)

console.log('Ícones gerados em', output)
