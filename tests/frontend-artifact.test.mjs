// Structural conformance of frontend/frontend.manifest.json against the
// MPS 1.0 frontend rules — the same rule set the registry sync enforces
// server-side via validateMpsFrontendArtifact
// (packages/greenfield-product-standard/src/frontend.ts in modula-latest).
// This suite mirrors those rules so a non-conformant artifact fails here,
// in the repo, before any release is cut — the 1.0.1 package shipped an
// artifact that failed ten of these checks at sync time.
// Run: node --test tests/
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const artifact = JSON.parse(readFileSync(join(root, 'frontend/frontend.manifest.json'), 'utf8'))
const product = JSON.parse(readFileSync(join(root, 'modula.product.json'), 'utf8'))

const COMPONENTS = new Set([
  'section', 'text', 'label', 'metadata', 'badge', 'image', 'icon', 'divider', 'stack', 'row', 'grid', 'scroll',
  'recordList', 'recordRow', 'field', 'button', 'menu', 'search', 'filter', 'sort', 'tabs', 'picker', 'toolbar',
  'emptyState', 'errorState', 'loadingState', 'media', 'progress',
])
const ACTIONS = new Set([
  'route.open', 'record.create', 'record.read', 'record.update', 'record.delete', 'record.restore', 'record.purge',
  'record.query', 'record.toggle', 'media.attach', 'media.open', 'media.detach', 'function.invoke', 'service.invoke',
  'extension.invoke', 'capability.invoke', 'settings.update', 'share', 'dismiss',
])
const VIEW_KINDS = new Set(['collection', 'detail', 'form', 'dashboard', 'settings', 'emptyState'])
const DATA_SOURCES = new Set(['record.query', 'record.detail', 'record.revisions', 'record.revision', 'record.media', 'settings', 'installation', 'capability', 'job'])
const FORBIDDEN_FIELDS = new Set([
  'script', 'rawjs', 'rawhtml', 'html', 'jsx', 'tsx', 'css', 'style', 'remotebundle', 'remoteentry',
  'customcomponentname', 'webview', 'unsafewebview', 'networkurl', 'eval',
])
const ROUTE_PATTERN = /^\/$|^\/(?:[a-z0-9-]+|:[a-z][a-zA-Z0-9]*)(?:\/(?:[a-z0-9-]+|:[a-z][a-zA-Z0-9]*))*\/?$/
const ALLOWED_ROOT = new Set([
  '$schema', 'schema', 'frontendSchemaVersion', 'mpsVersion', 'productId', 'releaseVersion', 'mode', 'entry',
  'hostRuntime', 'routes', 'views', 'navigation', 'actions', 'contributions', 'resources', 'settings',
  'capabilities', 'platformRequirements', 'accessibility',
])

const views = artifact.views ?? []
const routes = artifact.routes ?? []
const actions = artifact.actions ?? []
const viewIds = new Set(views.map(v => v.id))
const actionIds = new Set(actions.map(a => a.id))
const routePaths = new Set(routes.map(r => r.path))

function walkComponents(node, path, refs) {
  assert.ok(node && typeof node === 'object' && !Array.isArray(node), `${path}: component must be an object`)
  assert.ok(COMPONENTS.has(node.type), `${path}: unknown component type ${node.type}`)
  for (const key of ['action', 'actionId', 'submitActionId', 'restoreActionId', 'rowActionId', 'moveActionId']) {
    if (typeof node[key] === 'string') refs.add(node[key])
  }
  if (Array.isArray(node.actionIds)) node.actionIds.forEach(id => refs.add(id))
  if (Array.isArray(node.children)) node.children.forEach((child, i) => walkComponents(child, `${path}/children/${i}`, refs))
  if (node.fallback !== undefined) walkComponents(node.fallback, `${path}/fallback`, refs)
}

function collectFieldIds(node, ids) {
  if (!node || typeof node !== 'object') return
  if (node.type === 'field' && node.field && typeof node.field.id === 'string') ids.add(node.field.id)
  if (Array.isArray(node.children)) node.children.forEach(child => collectFieldIds(child, ids))
}

test('root shape: only allowed keys, MPS 1.0 identity fields', () => {
  for (const key of Object.keys(artifact)) assert.ok(ALLOWED_ROOT.has(key), `unknown root field ${key}`)
  assert.equal(artifact.schema, 'modula.frontend.1.0')
  assert.equal(artifact.frontendSchemaVersion, '1.0.0')
  assert.ok(artifact.mpsVersion === '1.0-RC' || artifact.mpsVersion === '1.0')
  assert.equal(artifact.mode, 'declarative')
  assert.equal(artifact.mode, product.frontend.mode)
})

test('identity matches the product manifest', () => {
  assert.equal(artifact.productId, product.identity.id)
  assert.equal(artifact.releaseVersion, product.identity.version)
  assert.equal(artifact.entry, product.frontend.artifact.entryView)
  assert.ok(viewIds.has(artifact.entry), 'entry view exists')
})

test('host runtime range and complete accessibility baseline', () => {
  assert.equal(typeof artifact.hostRuntime?.versionRange, 'string')
  assert.ok(artifact.hostRuntime.versionRange.length > 0)
  const a = artifact.accessibility
  assert.equal(a.declaration, 'host-baseline-with-product-semantics')
  for (const key of ['screenReader', 'scalableText', 'keyboardNavigation', 'reduceMotion']) assert.equal(a[key], true, key)
})

test('routes are well-formed, unique, and reference real views', () => {
  assert.ok(routes.length > 0)
  const seen = new Set()
  for (const route of routes) {
    assert.match(route.path, ROUTE_PATTERN, route.path)
    assert.ok(!seen.has(route.path), `duplicate route ${route.path}`)
    seen.add(route.path)
    if (route.viewId) assert.ok(viewIds.has(route.viewId), `route ${route.path} references unknown view ${route.viewId}`)
  }
})

test('views: unique ids, supported kinds, valid component trees and bindings', () => {
  assert.ok(views.length > 0)
  const seen = new Set()
  const refs = new Set()
  for (const view of views) {
    assert.ok(!seen.has(view.id), `duplicate view ${view.id}`)
    seen.add(view.id)
    assert.ok(VIEW_KINDS.has(view.kind), `view ${view.id} kind ${view.kind}`)
    assert.equal(typeof view.title, 'string')
    for (const binding of view.bindings ?? []) assert.ok(DATA_SOURCES.has(binding.source), `view ${view.id} binding source ${binding.source}`)
    walkComponents(view.root, `views/${view.id}/root`, refs)
    for (const [state, component] of Object.entries(view.states ?? {})) walkComponents(component, `views/${view.id}/states/${state}`, refs)
  }
  for (const id of refs) assert.ok(actionIds.has(id), `component references unknown action ${id}`)
})

test('actions: supported families, route and record wiring', () => {
  const seen = new Set()
  for (const action of actions) {
    assert.ok(!seen.has(action.id), `duplicate action ${action.id}`)
    seen.add(action.id)
    assert.ok(ACTIONS.has(action.family), `action ${action.id} family ${action.family}`)
    assert.equal(typeof action.label, 'string')
    if (action.family === 'route.open') assert.ok(routePaths.has(action.route), `action ${action.id} opens undeclared route ${action.route}`)
    if (action.family.startsWith('record.')) assert.match(action.recordType ?? '', /^[a-z][a-z0-9-]{0,63}$/, `action ${action.id} recordType must be a host collection name (native ProductUIDocument.isValidRecordType), not a schema id`)
    if (action.family === 'record.purge') assert.equal(action.confirm, true, 'record.purge requires confirm')
  }
})

test('action input shaping references real form fields', () => {
  const fieldIds = new Set()
  for (const view of views) collectFieldIds(view.root, fieldIds)
  for (const action of actions) {
    for (const transform of action.input?.transforms ?? []) {
      assert.ok(['richText.plainText@1', 'text.slug@1'].includes(transform.transform), `unsupported transform ${transform.transform}`)
      assert.ok(fieldIds.has(transform.source), `transform source ${transform.source} is not a declared field`)
    }
  }
})

test('no executable or unbounded fields anywhere in the artifact', () => {
  const walk = (value, path) => {
    if (Array.isArray(value)) return value.forEach((child, i) => walk(child, `${path}/${i}`))
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) {
      assert.ok(!FORBIDDEN_FIELDS.has(key.toLowerCase()), `forbidden field ${path}/${key}`)
      walk(child, `${path}/${key}`)
    }
  }
  walk(artifact, '')
})

test('1.0.2 surface: the composer is real, not the 1.0.x scaffold', () => {
  assert.deepEqual([...viewIds].sort(), ['compose', 'edition', 'home', 'preview'])
  const compose = views.find(v => v.id === 'compose')
  const fieldIds = new Set()
  collectFieldIds(compose.root, fieldIds)
  for (const field of ['kind', 'headline', 'standfirst', 'story', 'summary', 'buttonLabel', 'buttonTarget']) {
    assert.ok(fieldIds.has(field), `compose form is missing the ${field} field`)
  }
  const families = new Map(actions.map(a => [a.id, a.family]))
  assert.equal(families.get('create-edition'), 'record.create')
  assert.equal(families.get('update-edition'), 'record.update')
  assert.equal(families.get('delete-edition'), 'record.delete')
  assert.equal(actions.find(a => a.id === 'delete-edition').confirm, true)
  assert.equal(families.get('send-edition'), 'function.invoke')
  assert.equal(actions.find(a => a.id === 'send-edition').functionId, 'compose-edition')
  assert.ok(routePaths.has('/module/newsroom/compose'))
  assert.ok(routePaths.has('/module/newsroom/editions/:editionId'))
  assert.ok(routePaths.has('/module/newsroom/preview/:editionId'))
})

test('every recordType anywhere is the host collection name, bindings included', () => {
  // The schema-id bug lived in view bindings as well as record actions, so
  // pin both by name and then sweep the whole artifact: no recordType may
  // ever be anything but the editions collection the host accepts.
  const hostCollection = /^[a-z][a-z0-9-]{0,63}$/
  let bindings = 0
  for (const view of views) {
    for (const binding of view.bindings ?? []) {
      if (binding.recordType === undefined) continue
      bindings++
      assert.match(binding.recordType, hostCollection,
        `view ${view.id} binding ${binding.id} recordType must be a host collection name, not a schema id`)
      assert.equal(binding.recordType, 'editions', `view ${view.id} binding ${binding.id}`)
    }
  }
  assert.ok(bindings > 0, 'at least one view binding carries a recordType to pin')
  const found = []
  const walk = (value, path) => {
    if (Array.isArray(value)) return value.forEach((child, i) => walk(child, `${path}/${i}`))
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) {
      if (key === 'recordType') found.push([`${path}/${key}`, child])
      walk(child, `${path}/${key}`)
    }
  }
  walk(artifact, '')
  assert.ok(found.length >= bindings, 'recordType values exist to check')
  for (const [path, value] of found) {
    assert.match(value, hostCollection, path)
    assert.equal(value, 'editions', path)
  }
})

test('brand is lowercase modula in the package text', () => {
  for (const rel of ['package.json', 'module.manifest.json', 'modula.product.json', 'frontend/frontend.manifest.json']) {
    assert.doesNotMatch(readFileSync(join(root, rel), 'utf8'), /(?<![A-Za-z0-9_-])Modula(?![A-Za-z0-9_-])/, rel)
  }
})
