// Plain-node mirrors of the server's canonicalisation + digest helpers
// (packages/greenfield-protocol/src/canonical-json.ts and
// packages/greenfield-module-manifest/src/integrity.ts in modula-latest),
// so this repo's tests and release packaging can verify the stored digests
// without a server checkout. Verified byte-equivalent against the server's
// own functions for the 1.0.2 package files; the consistency tests also
// assert that the default key sort and the localeCompare key sort agree on
// every object in these files, which is the one place the two mirrors
// could diverge.
import {createHash} from 'node:crypto'

export function sortValue(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(sortValue)
  const sorted = {}
  for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key])
  return sorted
}

export function canonicalJsonStringify(value) {
  return JSON.stringify(sortValue(value))
}

export function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(item => stableJson(item)).join(',')}]`
  const entries = Object.entries(value)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
  return `{${entries.map(([key, entryValue]) => `${JSON.stringify(key)}:${stableJson(entryValue)}`).join(',')}}`
}

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function manifestChecksum(manifest) {
  return sha256Hex(stableJson(manifest))
}

// The package digest: sha256 over the canonical JSON of
// {manifest, product, package} with BOTH manifest integrity fields blanked
// (mirrors codegen's packageBytesForStoredManifest).
export function packageSha256For(manifest, productManifest, packageJson) {
  const blanked = {...manifest, integrity: {...manifest.integrity, manifestSha256: '', releaseSha256: ''}}
  return sha256Hex(canonicalJsonStringify({manifest: blanked, product: productManifest, package: packageJson}))
}
