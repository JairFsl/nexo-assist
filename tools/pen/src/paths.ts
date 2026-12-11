import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))

/** Absolute paths shared by the design tooling CLIs and tests. */
export const paths = {
  penFile: `${repoRoot}docs/nexo.pen`,
  tokensCss: `${repoRoot}apps/web/src/styles/tokens.css`,
  specsDir: `${repoRoot}docs/design-specs`,
}
