import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { loadPenDocument } from '../pen'
import { paths } from '../paths'
import { renderScreenSpec, slugify } from '../specs'

const files = new Map<string, string>()

for (const screen of loadPenDocument(paths.penFile).children) {
  const file = `${slugify(screen.name ?? '') || screen.id}.md`
  if (files.has(file)) throw new Error(`Duas telas geram o mesmo arquivo: ${file}`)
  files.set(file, renderScreenSpec(screen))
}

mkdirSync(paths.specsDir, { recursive: true })

for (const [file, spec] of files) {
  writeFileSync(`${paths.specsDir}/${file}`, spec)
  console.log(`Especificação escrita em ${paths.specsDir}/${file}`)
}

const stale = readdirSync(paths.specsDir).filter((file) => file.endsWith('.md') && !files.has(file))
if (stale.length > 0) {
  console.error(`Especificações sem tela correspondente no .pen (remova-as): ${stale.join(', ')}`)
  process.exitCode = 1
}
