# forge/ — verbatim Forge output (audit trail)

These files are the exact outputs of the step-9 Forge run
(`~/workspace/builder-programme/step-9/`, worktree
`/root/modula-worktrees/newsroom-dogfood`, branch `builder/newsroom-dogfood`,
HEAD `732d9a75`, template pin
`v2:09eafbc14f7fda8143e6e38eca01ba3a16f76b24`). They are **not** the shipped
files — the shipped files live at the repo root.

- `generated-manifest.json` — Forge manifest as generated. Declares only
  `functions` / `routes` / `schemas`; **no `newsroom` group** (Forge codegen
  cannot emit one yet). `source.repository` is the Forge hardcoded
  `modula-mod/modula-latest`.
- `product-manifest.json` — Forge MPS 1.0 product manifest as generated
  (`source.repository` likewise `modula-mod/modula-latest`).
- `package.json` — Forge package scaffold.
- `frontend-artifact.json` — Forge frontend scaffold artifact.
- `draft-input.json` — the exact Forge draft input (SHA-256
  `ac40350a677b0db981ad59e6ebf851bf60078385a9324b832f9948ef8474c2bb`).
- `validation.json` — 6/6 validation result for the generated module.
- `step2-summary.json` — hashes, pin, determinism proof (package SHA-256
  `7bd9a375a1f21367b6caa29c3a9a4704c19d4946cece289c108df1f1d5f83e3f`,
  6,364 bytes, deterministic across two generations).
- `gap-proof.json` — the augmentation proof: generated manifest +
  `contributions.newsroom` (3 editors) validates `valid: true`, 0 issues;
  recomputed `manifestSha256`
  `b4473fcccc54278d473d3944aafde4f9b15d51cb71d11e00de8c94590944e0ec`.

The shipped `module.manifest.json` is `generated-manifest.json` +
`contributions.newsroom` (from `gap-proof.json`) + the `source` corrections
documented in the root README (`repository` →
`modula-mod/modula-newsroom`, `releaseTag` → `newsroom-v1.0.0`,
`releaseAssetName` → `modula-newsroom-1.0.0.tgz`), with
`integrity.manifestSha256` recomputed over the final manifest
(`27d78d8b82c4e2f6bbfb6e6822170f56407fa2f8d79f196ed9ee11a9322f40ff`).
`integrity.releaseSha256` stays the Forge package digest `7bd9a375…` (the
digest of the deterministic codegen package; the shipped `.tgz` digest is
carried by `provenance.packageChecksum` on the release).
