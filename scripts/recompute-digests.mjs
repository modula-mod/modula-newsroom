// Recompute the stored digests after an intentional package-text change,
// using the same mirrors the consistency tests verify with. This writes
// only the four package files in this repo: no registry, no release, no
// signing, no publishing. A changed-bytes-under-an-existing-version
// question is the owner's and is not answered by running this.
import {readFileSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {canonicalJsonStringify, manifestChecksum, packageSha256For, sha256Hex} from './lib-canonical.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const readJson = rel => JSON.parse(readFileSync(join(root, rel), 'utf8'))
const writeCanonical = (rel, value) => writeFileSync(join(root, rel), `${canonicalJsonStringify(value)}\n`)

const pkg = readJson('package.json')
const manifest = readJson('module.manifest.json')
const product = readJson('modula.product.json')
const frontend = readJson('frontend/frontend.manifest.json')
writeCanonical('frontend/frontend.manifest.json', frontend)
const frontendSha256 = sha256Hex(readFileSync(join(root, 'frontend/frontend.manifest.json')))
product.frontend.artifact.sha256 = frontendSha256
product.release.provenance.frontendSha256 = frontendSha256
manifest.integrity.releaseSha256 = packageSha256For(manifest, product, pkg)
manifest.integrity.manifestSha256 = manifestChecksum({...manifest, integrity: {...manifest.integrity, manifestSha256: ''}})
writeCanonical('package.json', pkg)
writeCanonical('modula.product.json', product)
writeCanonical('module.manifest.json', manifest)
console.log('digests recomputed; registry untouched')
