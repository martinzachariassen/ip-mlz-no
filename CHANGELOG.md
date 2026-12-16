# Changelog

All notable changes to ip.mlz.no are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
follows [Semantic Versioning](https://semver.org/).

## [2.2.1] - 2026-12-16

### Changed

- Deploys log in to Google Cloud with two narrower accounts: production
  only from the `production` environment on `main`, and pull request
  previews with an account limited to Hosting and read-only Cloud Run. The
  production account lost its project-wide service account and storage
  rights (#60, #66).
- `bun run lint` (and so the pre-commit hook) now fails on unformatted Go
  code. `bun run dev` answers 400 to a malformed path, stops the Go service
  when it exits, and serves `/ip` on 127.0.0.1 only (#61).
- `verify.sh` refuses to run against a port that is already taken, compares
  the full `/ip` body, checks every CSP directive it relies on and the
  cache rules for scripts and styles, and prints the logs when it fails
  (#62).
- Dependencies: Biome 2.6.11, firebase-tools 15.39.0 and
  `jdx/mise-action` 5.5.0 (#43, #44, efd7781).

### Fixed

- Every `/ip` response is `no-store`, including errors such as `/ip/`,
  which a CDN could otherwise keep for ten minutes. An empty first
  `X-Forwarded-For` value is rejected instead of answered with the proxy's
  address (#55).
- A copy that fails is no longer shown as copied (#56).
- A response from `/ip` that isn't an address shows the failure state
  instead of being displayed (#57).
- After a failed lookup, the page retries as soon as it is back online or
  in focus, and an older lookup can no longer overwrite a newer one. It
  also works in browsers without `AbortSignal.timeout` (#59).
- The failure state settles on `–.–.–.–` instead of cycling through random
  IPv4-like digits (#63).
- Without JavaScript the page shows a centred message with a link to
  `/ip`, and hides the controls that can't work (#64).
- The CIDR confirmation wraps on narrow screens, and the footer link stays
  visible on short ones (#58).
- Screen readers get a page heading, the "tap to copy" hint meets AA
  contrast, and the button is marked disabled in the failure state (#65).

## [2.2.0] - 2026-12-04

### Added

- Light and dark follow the system and remember a choice from the new
  switch in the corner, with the same circular reveal as mlz.no. The theme
  is set before first paint, so a dark page never flashes light (#40).
- Cookie-free visit counts from [analytics.mlz.no](https://github.com/martinzachariassen/analytics-mlz-no):
  page views, the link to mlz.no and one `copy` event (plain or CIDR). The
  address is never sent, and no IP address or user agent is stored (#40).
- A `Cross-Origin-Resource-Policy: same-origin` header, with `cross-origin`
  for the social card so link previews can still load it (#40).
- `SECURITY.md`, an OpenSSF Scorecard workflow and unit tests for the page
  (`bun test`), run by `verify.sh` in CI and before every deploy (#40).
- A README that explains the design decisions, privacy and the measured
  numbers, with an animated demo in light and dark (#40).

### Changed

- Colours follow the mlz brand v2 palette; the fonts stay on brand v1. The
  social card and README banners are regenerated (#40).
- An unknown path still answers 404, but now only redirects to the home
  page instead of showing a designed not-found page (#40).
- The CSP allows `t.mlz.no` for the analytics script and its requests, and
  nothing else beyond the site itself (#40).
- `bun run dev` is a small Bun server: `/ip` from the real Go service
  answering as a documentation address (`DEV_IP` to change it), live reload
  with styles swapped in place, and a Go restart on `.go` changes. The
  Hosting emulator stays in `verify.sh` and `bun run dev:hosting` (#40).

### Removed

- The hex and binary views (**H**, **B** and **Esc**) (#40).
- The glitch effect in the footer (#40).
- The curl command in the footer and the page descriptions. `/ip` is
  unchanged and still documented in the README and `llms.txt` (#40).

### Fixed

- The Go service shuts down gracefully on SIGTERM (#40).

### Security

- Cloud Run's request log for the `/ip` service is excluded from Cloud
  Logging, so no visitor's address is stored (#40).

## [2.1.2] - 2026-11-22

### Changed

- Tooling moved to the latest releases, with exact versions pinned in
  `mise.toml`: Bun 1.4.5, Node 26.13.1, Go 1.27.4 (`server/go.mod` now
  targets Go 1.27) and Terraform 1.17.2. Biome, firebase-tools, the Google
  Terraform providers and the GitHub Actions are current too, and
  `biome.json` follows the installed Biome schema (#36).
- The Terraform lock file carries checksums for Linux and macOS, so CI's
  read-only validation passes (#36).

### Fixed

- The GCP project display name in `infra/` now matches the one in use
  (What's my IP), so `terraform plan` shows no drift (#37).

## [2.1.1] - 2026-11-10

### Dependencies

- Routine updates of Biome, firebase-tools, `jdx/mise-action` and the
  Google Terraform providers (#28, #29, #30).

## [2.1.0] - 2026-10-27

### Added

- A quiet footer with a link back to [mlz.no](https://mlz.no) and the
  command `$ curl ip.mlz.no/ip`, on the home and 404 pages. On the home page,
  clicking the command copies it and the hint line confirms. The footer
  hides on very short viewports so it never crowds the address (#22).
- README and `llms.txt` show `curl -4` and `curl -6` to force an address
  family (#22).
- **H** and **B** show the address in hex or binary, scrambling between
  formats; **Esc** goes back. Copying always uses the plain address (#22).
- The page re-checks the address when the tab regains focus or the network
  changes (at most every 10 s, no polling) and scrambles to the new one, for
  example after turning on a VPN. The tab title shows the address (#22).
- The brand "rise" entrance for the address, hint and footer (#22).
- The ambient glitch from mlz.no in the footer: every few seconds one to
  three letters flicker in `--accent` and `--glitch-2`, on the home and 404
  pages. Off with reduced motion and while the tab is hidden. The 404 code
  glitches once on load and again on hover (#22).
- An Open Graph card (`public/assets/social/og.png`, 1200×630) rendered from
  `tools/og/og.html`, with `summary_large_image` for link previews (#22).
- JSON-LD (`WebApplication`) and `llms.txt` describing the page and `/ip`
  (#22).
- 512px and maskable app icons in the web manifest (#22).
- `CHANGELOG.md`, a pull request template, a bug report issue form and
  `CODEOWNERS` (#22).

### Changed

- Aligned with the mlz brand: the favicon is the brand mark, dark-theme
  `--fg-muted` matches the brand value, and the brand's `--fg-secondary`,
  `--border` and `--radius` tokens are available (#22).
- Smoother motion throughout: digits fade in as they lock instead of
  snapping, the hover underline and separators run off one animated value,
  pressing the address nudges it instead of scaling the text, the hint line
  swaps out and in without flashing violet, and footer links get a growing
  underline. Footer hover no longer sticks after a tap on touch screens,
  and copying the command swaps `$` for a check mark (#22).
- Clearer page and manifest description that mentions the `/ip` endpoint
  (#22).
- README gets a light/dark site banner and a link row, in line with mlz.no,
  and the same structure as mlz-no and domeneshop-mcp: a "What's in it"
  table, a key table, project layout, troubleshooting and security (#22, #25).
- `package.json` `version` now tracks releases (it was left at 1.0.0 for
  2.0.0) (#22).
- `CLAUDE.md` documents commits, pull requests and the release process
  (#22).

### Dependencies

- Biome 2.6 and `jdx/mise-action` 5.2.1, then 5.2.2 (#13, #24).

## [2.0.0] - 2026-10-23

### Changed

- `/ip` is now served by a Go Cloud Run service (`ip-go`) instead of Cloud
  Functions. Hosting rewrites `/ip` to it. The response is unchanged: the bare
  address as plain text, `no-store` (#14).
- `ip-go` runs as the role-less `ip-go-runtime` service account, validates the
  forwarded address before echoing it, and is capped at one instance (#14).
- Full review: hardening, developer-experience fixes, cleanup and docs (#12).
- The project is renamed to `ip-mlz-no` (#10).

### Removed

- Cloud Functions and its leftovers (#15).

### Infrastructure

- GCP and GitHub setup is managed with Terraform in `infra/`: project, APIs,
  Workload Identity Federation (matched on the numeric repository ID), deploy
  and runtime service accounts, Hosting site and domain, and repo settings
  (#12, #14).
- Billing account and budget are no longer Terraform inputs (#16, #17).
- `.gitignore` and redundant config comments trimmed (#18).

### Dependencies

- Routine updates of Bun packages, GitHub Actions and the then-current
  functions dependencies (#3, #6, #7, #8, #9, #11).

## [1.0.0] - 2026-09-06

### Added

- First release of ip.mlz.no: the visitor's public IPv4 or IPv6 address in
  large type, fitted to the screen, with click or **C** to copy and **R** to
  copy as CIDR, light and dark themes, and a plain-text `/ip` endpoint.

[2.2.1]: https://github.com/martinzachariassen/ip-mlz-no/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/martinzachariassen/ip-mlz-no/compare/v2.1.2...v2.2.0
[2.1.2]: https://github.com/martinzachariassen/ip-mlz-no/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/martinzachariassen/ip-mlz-no/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/martinzachariassen/ip-mlz-no/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/martinzachariassen/ip-mlz-no/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/martinzachariassen/ip-mlz-no/releases/tag/v1.0.0
