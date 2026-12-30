# CLAUDE.md

"What is my IP" site at https://ip.mlz.no: static files on Firebase Hosting
plus one Go Cloud Run service (`/ip`). See README.md for the full rationale.

## Commands

```sh
mise install       # Bun, Node, Go, Terraform and shellcheck, pinned in mise.toml
bun install        # dependencies and the pre-commit hook
bun run dev        # site + /ip as 203.0.113.42 (DEV_IP=...), live reload: http://127.0.0.1:5051
bun run dev:server # only the Go /ip service: http://127.0.0.1:8080/ip
bun run dev:hosting  # real Hosting emulator: http://127.0.0.1:5050 (not 5000: AirPlay)
bun run test:server  # go vet + go test
bun run test:web     # bun test ./tests (format.js, refresh.js)
bun run lint       # biome ci . + shellcheck + gofmt check (also the pre-commit hook)
bun run format     # biome check --write . + gofmt -w
./scripts/verify.sh  # both test suites, boots emulator, asserts headers/cache/`/ip`
```

`verify.sh` is the quality gate: CI and the deploy job run the same file.
Run it after any change to `firebase.json`, `server/`, `public/index.html` or
`public/404.html`. It compares security and cache headers with exact values,
so a deliberate change in `firebase.json` is made in both files.
It boots its own emulator on 5050, so stop `dev:hosting` first. `bun run dev`
(`scripts/dev.js`) only applies the catch-all headers, not Hosting's per-path
rules, so it doesn't replace `verify.sh`.

PRs also get `deploy-preview` (`preview.yml`): a Hosting preview channel,
deployed with the `gh-preview` login. It doesn't test the production login or
the Cloud Run deploy, and its `/ip` is the production service, so `server/`
changes are only tested by `verify.sh`. Fork and Dependabot PRs skip it, and
the skipped check counts as passing. A merge to `main` deploys to prod and
smoke-tests it.

## Layout

- `public/`: served as-is, with no build step. Plain ES modules in `js/` and
  `@import`ed CSS in `css/` (`style.css` is the entry point).
- `server/`: the `/ip` handler, a standard-library-only Go module deployed to
  Cloud Run service `ip-go` by `deploy.yml`. Hosting rewrites `/ip` to it.
- `firebase.json`: rewrites, security headers, cache policy (JSONC).
- `infra/`: Terraform for the GCP and GitHub setup. Run plan and apply by hand
  with tokens from the environment (`infra/README.md`). CI only runs `fmt` and
  `validate`.
- `tools/`: recipes for the README images (`tools/README.md`).

## Invariants: don't break these

### Cloud Run

- `--max-instances 1` (in `deploy.yml`) is the cost ceiling; there is no rate
  limiter behind it.
- `ip-go` runs as `ip-go-runtime` (`infra/run.tf`), which has no roles, and is
  built as `ip-go-build`, which can't read the state bucket. Don't grant either
  more, and don't drop `--service-account` or `--build-service-account` from
  `deploy.yml`.
- The `ip-go` request log is excluded from Cloud Logging (`infra/run.tf`), so
  no caller's address is stored. Don't remove it, and don't make the service
  log requests itself.
- The service must validate the forwarded address (`clientAddr()`) before
  echoing it. On the raw Cloud Run URL, X-Forwarded-For is caller-controlled.
- `/ip` returns the bare address as plain text and stays `no-store`.

### Hosting and CSP

- `firebase.json` `headers` is **last-match-wins**: catch-all first,
  specific overrides after.
- CSP is `'self'` plus `https://t.mlz.no` (analytics.mlz.no) in `script-src`
  and `connect-src`: no inline scripts or styles, no other origin.
  Fonts are self-hosted in `public/assets/fonts/`. The JSON-LD block in
  `index.html` is data, not script, so CSP doesn't apply to it.
- Analytics: `index.html` loads `https://t.mlz.no/api/script.js` (site
  `6uk3yxaxfr86`), and `verify.sh` checks the tag and the CSP together. Page
  views and the footer's outbound link are automatic; the only custom event
  is `copy` with `format: plain|cidr`, sent from `copyValue()` in `main.js`.
  Keep the name (the dashboard depends on it) and never send the address.
- `404.html` is only a redirect to `/`, not a page: keep it bare, and keep
  its URLs root-relative, because it is served at arbitrary paths.

### Frontend

- Colours, radius and easing in `public/css/tokens.css` are vendored from mlz
  brand v2 (https://mlz.no/brand/BRAND.md). Change them there first; don't
  invent new ones. The fonts (Rajdhani, IBM Plex Mono) deliberately stay on
  brand v1. Icons in `public/assets/icons/` are the brand mark.
- The theme is `data-theme` on `<html>`, set before first paint by the
  blocking `js/theme-init.js` (system default, or the reader's stored choice)
  and switched by `js/theme-toggle.js`, as on mlz.no. Dark values live under
  `[data-theme="dark"]` in `tokens.css`, never in a `prefers-color-scheme`
  query.

### Project and IAM

- The firebase project ID (`what-is-my-ip-f7210`) is intentional and can't
  be renamed. It lives in `.firebaserc`, the workflows, `verify.sh` and
  `infra/` (`variables.tf`, the backend in `versions.tf`).
- GCP IAM/WIF, APIs, and GitHub repo settings or rules are changed in
  `infra/`, never in a console. Console edits show up as drift in the next
  plan. The service and Hosting config stay in `deploy.yml` (Cloud Build and
  `firebase deploy`). Don't move them into Terraform.
- WIF matches on the repository's numeric ID (`infra/wif.tf`), not its name,
  so a rename can't break deploys again.
- `gh-deploy` is only bound to `attribute.deploy_target/production` (the
  `production` environment on `main`) and `gh-preview` to `.../preview`.
  Don't bind either to the whole repository, and don't give either
  project-wide `iam.serviceAccountUser` or an unconditional storage role
  that reaches objects (`storage.bucketViewer` only lists buckets).
  `id-token: write` belongs on the jobs that log in, not the workflow.

## Comments

No comments in code, config or other files unless strictly necessary
(a non-obvious *why* that the code can't express). Don't add explanatory,
narrating or section-divider comments.

## Social card

`public/assets/social/og.png` and `.github/assets/social-preview.png` are
rendered in mlz-no (`tools/og/`, `bun run og`) with the other mlz cards and
copied here; don't edit them in this repo. See `tools/README.md`.

## Frontend preview

`?v4`, `?v6`, `?fail` on the page URL render a documentation address or the
error state without calling `/ip`. Use them to check layout changes.
Headless Chrome won't go below ~500px wide, so check the narrow (≤480px)
IPv6 wrap with real device emulation.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):
`type: short description`, e.g. `fix: ...`, `feat: ...`, `chore: ...`,
`docs: ...`, `release: ...`. See `git log` for examples.

## Pull requests

Always use `.github/pull_request_template.md` when opening a PR; don't write
a free-form description. Tick what applies and mark the rest N/A.

## Releases

Versions follow [SemVer](https://semver.org/); `CHANGELOG.md` ([Keep a
Changelog](https://keepachangelog.com/en/1.1.0/), in English) and `version`
in `package.json` are the source.

1. Branch `release/vX.Y.Z`. Write the new `CHANGELOG.md` section by hand from
   `git log <last tag>..HEAD` (group as Added/Changed/Fixed/Removed, fold
   Dependabot bumps into one "Dependencies" line, reference PR numbers),
   bump `package.json`, add the compare link at the bottom.
2. Commit as `release: vX.Y.Z` and open a PR from the template.
3. After it is merged and the Deploy run on `main` is green, tag the merge
   commit (`git tag -a vX.Y.Z`), push the tag, and run
   `gh release create vX.Y.Z --verify-tag` with the new changelog section as
   notes. Merging and tagging are outward-facing: only when Martin asks.
