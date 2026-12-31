import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'

/** Eight letters that change when any picture in the folder does. */
export async function versionOf(folder) {
  const hash = createHash('sha256')
  for (const file of (await readdir(folder)).sort()) {
    hash.update(file).update(await readFile(resolve(folder, file)))
  }
  return hash.digest('hex').slice(0, 8)
}
