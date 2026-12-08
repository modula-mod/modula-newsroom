// Build the Newsroom 1.0.2 GitHub-release package from the repo files:
// a deterministic tar.gz plus its provenance.json, byte-for-byte the
// layout the registry sync verifies (same tar flags as the 1.0.1 build).
//
// Usage:
//   node scripts/build-release-package.mjs --release-commit <full sha> [--out <dir>]
//
// The release commit is the commit the release tag will point at (the
// merge commit of the 1.0.2 PR) — it is recorded in the provenance, so it
// must be supplied at release time; it cannot be known from inside the
// repo. Output defaults to /tmp/newsroom-1.0.2-package.
//
// This script only writes files under --out. It does NOT create a GitHub
// release, sync the registry, sign, or publish — each of those is a
// separate governed step. Run it on GNU tar (the VPS), as the 1.0.1
// package was built. A checksum mismatch is a hard failure: the script
// verifies every stored digest before packing and refuses to continue.
import {execFileSync} from 'node:child_process'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {canonicalJsonStringify, manifestChecksum, packageSha256For, sha256Hex} from './lib-canonical.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = name => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}
const releaseCommit = arg('--release-commit')
const outDir = resolve(arg('--out') ?? '/tmp/newsroom-1.0.2-package')
if (!releaseCommit || !/^[a-f0-9]{40}$/.test(releaseCommit)) {
  console.error('error: --release-commit <40-char sha> is required (the commit the newsroom-v1.0.2 tag will point at)')
  process.exit(1)
}
const fail = message => {
  console.error(`error: ${message}`)
  process.exit(1)
}

const FILES = ['frontend/frontend.manifest.json', 'modula.product.json', 'module.manifest.json', 'package.json']
const bytes = Object.fromEntries(FILES.map(rel => [rel, readFileSync(join(repoRoot, rel))]))
const manifest = JSON.parse(bytes['module.manifest.json'])
const product = JSON.parse(bytes['modula.product.json'])
const pkg = JSON.parse(bytes['package.json'])
const frontendBytes = bytes['frontend/frontend.manifest.json']

// ---- Verify the stored files before packing (hard failure on mismatch) ----
for (const rel of FILES) {
  if (bytes[rel].toString('utf8') !== `${canonicalJsonStringify(JSON.parse(bytes[rel]))}\n`) fail(`${rel} is not canonical JSON + newline`)
}
if (manifest.version !== '1.0.2' || product.identity.version !== '1.0.2' || pkg.version !== '1.0.2') fail('version is not 1.0.2 in every file')
const frontendSha256 = sha256Hex(frontendBytes)
if (product.frontend.artifact.sha256 !== frontendSha256) fail('frontend sha256 does not match the product manifest')
if (product.release.provenance.frontendSha256 !== frontendSha256) fail('frontend sha256 does not match the release provenance block')
const recomputedManifestSha = manifestChecksum({...manifest, integrity: {...manifest.integrity, manifestSha256: ''}})
if (manifest.integrity.manifestSha256 !== recomputedManifestSha) fail(`manifestSha256 mismatch: stored ${manifest.integrity.manifestSha256} != recomputed ${recomputedManifestSha}`)
if (manifest.integrity.releaseSha256 !== packageSha256For(manifest, product, pkg)) fail('releaseSha256 does not reproduce from the stored files')
if (manifest.source.releaseTag !== 'newsroom-v1.0.2' || manifest.source.releaseAssetName !== 'modula-newsroom-1.0.2.tgz') fail('manifest source block is not the 1.0.2 release identity')

// ---- Deterministic tar.gz (same flags as the 1.0.1 build) ----
const stage = join(outDir, 'pkg')
mkdirSync(join(stage, 'package/frontend'), {recursive: true})
for (const rel of FILES) writeFileSync(join(stage, 'package', rel), bytes[rel])
const tgzPath = join(outDir, 'modula-newsroom-1.0.2.tgz')
execFileSync('tar', [
  '--format=ustar', '--sort=name', '--owner=0', '--group=0', '--numeric-owner', '--mtime=@0', '--mode=0644',
  '-I', 'gzip -n', '-cf', tgzPath, '-C', stage,
  'package/frontend/frontend.manifest.json', 'package/modula.product.json', 'package/module.manifest.json', 'package/package.json',
], {stdio: 'inherit'})
const tgzBytes = readFileSync(tgzPath)
const packageChecksum = sha256Hex(tgzBytes)

// ---- Provenance (canonical JSON, no trailing newline) ----
const provenance = {
  channel: 'development',
  dataSchemaVersion: '1.0.0',
  frontendArtifact: 'frontend/frontend.manifest.json',
  frontendChecksum: frontendSha256,
  generatedAt: new Date().toISOString(),
  greenfieldManifestChecksum: manifest.integrity.manifestSha256,
  kind: 'module',
  manifestSchemaVersion: '2.1.0',
  moduleStandardVersion: '2.1.0',
  mpsVersion: '1.0',
  packageChecksum,
  packageFile: 'modula-newsroom-1.0.2.tgz',
  productId: 'digital.modula.newsroom',
  productManifestChecksum: sha256Hex(bytes['modula.product.json']),
  releaseCommit,
  releaseTag: 'newsroom-v1.0.2',
  repository: 'modula-mod/modula-newsroom',
  standardManifestChecksum: null,
  version: '1.0.2',
}
const provenancePath = join(outDir, 'newsroom-v1.0.2.provenance.json')
writeFileSync(provenancePath, Buffer.from(canonicalJsonStringify(provenance), 'utf8'))

console.log(`package:    ${tgzPath} (${tgzBytes.length} bytes)`)
console.log(`  sha256:   ${packageChecksum}`)
console.log(`provenance: ${provenancePath}`)
console.log(`  frontendChecksum:           ${frontendSha256}`)
console.log(`  greenfieldManifestChecksum: ${manifest.integrity.manifestSha256}`)
console.log(`  productManifestChecksum:    ${provenance.productManifestChecksum}`)
console.log('Next steps are governed and NOT done by this script: create the GitHub release')
console.log('newsroom-v1.0.2 with these two assets, then registry sync, sign, publish.')
