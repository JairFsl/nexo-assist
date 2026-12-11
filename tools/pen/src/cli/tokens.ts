import { writeFileSync } from 'node:fs'
import { loadPenDocument } from '../pen'
import { paths } from '../paths'
import { renderTokensCss } from '../tokens'

writeFileSync(paths.tokensCss, renderTokensCss(loadPenDocument(paths.penFile)))
console.log(`Tokens escritos em ${paths.tokensCss}`)
