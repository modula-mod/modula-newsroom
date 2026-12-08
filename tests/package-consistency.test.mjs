// Cross-file consistency of the 1.0.2 package: identity, versions and
// digests must agree across package.json, module.manifest.json,
// modula.product.json and frontend/frontend.manifest.json, and every file
// must be canonical JSON + newline (the form the registry sync verifies).
// Run: node --test tests/
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {canonicalJsonStringify, manifestChecksum, packageSha256For, sha256Hex} from '../scripts/lib-canonical.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(root, rel))
const pkg = JSON.parse(read('package.json'))
const manifest = JSON.parse(read('module.manifest.json'))
const product = JSON.parse(read('modula.product.json'))
const frontendBytes = read('frontend/frontend.manifest.json')
const frontend = JSON.parse(frontendBytes)

test('every package file is canonical JSON + newline', () => {
  for (const rel of ['package.json', 'module.manifest.json', 'modula.product.json', 'frontend/frontend.manifest.json']) {
    const bytes = read(rel)
    assert.equal(bytes.toString('utf8'), `${canonicalJsonStringify(JSON.parse(bytes))}\n`, rel)
  }
})

test('version 1.0.2 everywhere', () => {
  assert.equal(pkg.version, '1.0.2')
  assert.equal(manifest.version, '1.0.2')
  assert.equal(manifest.extensionProduct.version, '1.0.2')
  assert.equal(product.identity.version, '1.0.2')
  assert.equal(frontend.releaseVersion, '1.0.2')
  for (const fn of manifest.contributions.functions) assert.equal(fn.version, '1.0.2', fn.id)
})

test('identity is consistent across the four files', () => {
  assert.equal(manifest.moduleId, 'digital.modula.newsroom')
  assert.equal(product.identity.id, manifest.moduleId)
  assert.equal(frontend.productId, manifest.moduleId)
  assert.equal(manifest.publisher.publisherId, product.publisher.id)
  assert.equal(manifest.source.repository, 'modula-mod/modula-newsroom')
  assert.equal(product.source.repository, manifest.source.repository)
  assert.equal(manifest.source.releaseTag, 'newsroom-v1.0.2')
  assert.equal(manifest.source.releaseAssetName, 'modula-newsroom-1.0.2.tgz')
  assert.equal(product.frontend.artifact.path, 'frontend/frontend.manifest.json')
  assert.equal(product.frontend.artifact.entryView, frontend.entry)
})

test('frontend sha256 is bound in the product manifest', () => {
  const digest = sha256Hex(frontendBytes)
  assert.equal(product.frontend.artifact.sha256, digest)
  assert.equal(product.release.provenance.frontendSha256, digest)
})

test('manifestSha256 recomputes over the stored manifest', () => {
  const recomputed = manifestChecksum({...manifest, integrity: {...manifest.integrity, manifestSha256: ''}})
  assert.equal(manifest.integrity.manifestSha256, recomputed)
})

test('releaseSha256 reproduces from the stored files', () => {
  assert.equal(manifest.integrity.releaseSha256, packageSha256For(manifest, product, pkg))
})

test('contributions: functions restored, newsroom group and editions schema intact', () => {
  const fnIds = manifest.contributions.functions.map(f => f.functionId).sort()
  assert.deepEqual(fnIds, ['compose-edition', 'preview-edition'])
  const editors = manifest.contributions.newsroom
  assert.equal(editors.length, 3)
  assert.deepEqual(editors.map(e => e.kind).sort(), ['announcement', 'paper', 'release-note'])
  for (const editor of editors) assert.deepEqual(editor.blocks, ['headline', 'standfirst', 'story', 'summary', 'button'])
  assert.equal(manifest.contributions.schemas.length, 1)
  assert.equal(manifest.contributions.schemas[0].collection, 'editions')
})

test('permissions are the two edition record permissions (schema unchanged, additive only)', () => {
  assert.deepEqual(
    manifest.permissions.map(p => p.permission).sort(),
    ['records:module.digital.modula.newsroom.editions:read', 'records:module.digital.modula.newsroom.editions:write'],
  )
  assert.deepEqual(
    product.permissions.map(p => p.id).sort(),
    manifest.permissions.map(p => p.permission).sort(),
  )
})

test('key-ordering agreement: default sort and localeCompare sort agree on every object', () => {
  // lib-canonical mirrors two different server canonicalisers (default sort
  // for canonical JSON, localeCompare for the manifest checksum). If they
  // ever disagreed on these files, the digest mirrors could diverge from
  // the server — fail loudly instead.
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!value || typeof value !== 'object') return
    const keys = Object.keys(value)
    assert.deepEqual([...keys].sort((a, b) => a.localeCompare(b)), [...keys].sort())
    Object.values(value).forEach(walk)
  }
  ;[pkg, manifest, product, frontend].forEach(walk)
})
