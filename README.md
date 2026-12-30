<p align="center">
  <a href="https://ip.mlz.no">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png" />
      <img src=".github/assets/banner-light.png" alt="The site showing the documentation address 203.0.113.42 in large type, the hint &quot;press C to copy plain · R for CIDR&quot; beneath it, and a footer link to mlz.no" width="100%" />
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/deploy.yml"><img src="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/deploy.yml/badge.svg" alt="Deploy"></a>
  <a href="https://github.com/martinzachariassen/ip-mlz-no/releases/latest"><img src="https://img.shields.io/github/v/release/martinzachariassen/ip-mlz-no" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/martinzachariassen/ip-mlz-no" alt="License: MIT"></a>
  <a href="https://developer.mozilla.org/en-US/observatory/analyze?host=ip.mlz.no"><img src="https://img.shields.io/badge/Mozilla_Observatory-A%2B-brightgreen" alt="Mozilla Observatory: A+"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/martinzachariassen/ip-mlz-no"><img src="https://api.scorecard.dev/projects/github.com/martinzachariassen/ip-mlz-no/badge" alt="OpenSSF Scorecard"></a>
</p>

<p align="center">
  <a href="https://ip.mlz.no"><b>Live site</b></a>
  &nbsp;·&nbsp;
  <a href="#usage"><b>Usage</b></a>
  &nbsp;·&nbsp;
  <a href="#design-decisions"><b>Design decisions</b></a>
  &nbsp;·&nbsp;
  <a href="#development"><b>Development</b></a>
  &nbsp;·&nbsp;
  <a href="#cicd"><b>Deploys</b></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

A minimal "what is my IP" site, live at [ip.mlz.no](https://ip.mlz.no). It
shows your public IPv4 or IPv6 address in large type, copies it on click, and
serves it as plain text at `/ip`. It is a static frontend on Firebase Hosting
plus one small Go service on Cloud Run, with no build step.

The address in the banner is
[RFC 5737](https://www.rfc-editor.org/rfc/rfc5737) documentation space, not a
real one.

## Usage

Open [ip.mlz.no](https://ip.mlz.no), or call the endpoint directly:

```sh
curl https://ip.mlz.no/ip
# 203.0.113.9

curl -4 https://ip.mlz.no/ip   # force IPv4
curl -6 https://ip.mlz.no/ip   # force IPv6, if your network has it
```

The response is the bare address as plain text. It is never cached
(`Cache-Control: no-store, private`), and anything other than `GET` or `HEAD`
answers `405`. Use `https://`: plain `http://` answers with an empty redirect,
so `curl` prints nothing.

On the page:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.gif" />
    <img src=".github/assets/demo-light.gif" alt="The documentation address 203.0.113.42 scrambles into place, and the hint confirms it was copied as plain text and as 203.0.113.42/32" width="100%" />
  </picture>
</p>

| Key | Does |
| --- | --- |
| Click, tap or **C** | Copy the address |
| **R** | Copy it as a CIDR: `/32` for IPv4, `/128` for IPv6 |

## Design decisions

- **Static files and one small service, not a framework.** The page is plain
  HTML, CSS and ES modules served as-is, so there is no build to break and
  what's in `public/` is exactly what ships. Only reading the caller's address
  has to run per request.
- **Go on Cloud Run behind Hosting, not Hosting alone.** Static hosting can't
  see the client's address; a Hosting rewrite to Cloud Run can, on the same
  origin, so the page needs no other origin to learn it. The service uses only
  Go's standard library, so there are no dependencies to patch.
- **A cost ceiling, not a rate limiter.** `--max-instances 1` and a 10 second
  timeout bound the worst-case bill, and a budget alert in the GCP console
  watches it. A rate limiter needs shared state or a paid WAF, which would
  cost more than the abuse it stops. The trade-off is that a flood slows `/ip`
  for everyone, not only for whoever sends it.
- **Validate the address, don't trust the proxy chain.** Through Hosting,
  Google's front end sets `X-Forwarded-For`. The raw Cloud Run URL is public
  too, and there it is whatever the caller sends. The service parses it with
  `net/netip`, unwraps IPv4-mapped IPv6 and refuses anything that isn't an
  address, so a spoofed value can only mislead the person who sent it.
- **Headers as config, proven by one script.** Security headers and cache
  rules live in [`firebase.json`](firebase.json).
  [`scripts/verify.sh`](scripts/verify.sh) boots the emulator and asserts
  their exact values, and CI, the deploy job and a local run all execute that
  same file, so a pass means the same thing everywhere.
- **No keys and no standing rights.** GitHub logs in to Google Cloud through
  Workload Identity Federation, matched on the repository's numeric ID so a
  rename can't break it. Only the `production` environment on `main` gets the
  deploy account, and PR previews get a second account that can only touch
  Hosting and read Cloud Run. Neither can change project IAM, so Terraform is
  applied by hand, and the service runs as an account with no roles at all.
- **Count visits, store no one.** Visits and clicks go to my own cookie-free
  [analytics.mlz.no](https://github.com/martinzachariassen/analytics-mlz-no),
  and the service's request log is excluded from Cloud Logging. See
  [Privacy](#privacy).
- **Single-key shortcuts, on purpose.** **C** and **R** work anywhere on the
  page and can't be turned off, which doesn't meet
  [WCAG 2.1.4](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html).
  Copying without aiming for anything is the point of the page, there is no
  text field to clash with, and the worst an accidental press does is replace
  the clipboard.

## What's in it

| | |
| --- | --- |
| **One click to copy** | Click, tap or press **C** to copy the address, **R** for a CIDR. |
| **Fitted type** | IPv4 and IPv6 are sized to fit any screen, and a long IPv6 address wraps onto two lines on a phone. |
| **Follows your network** | Turn on a VPN and the address scrambles to the new one. The page checks again when the tab regains focus or the network changes, at most every 10 seconds, and never polls. |
| **mlz brand** | Colours (brand v2), type, icons and the rise entrance come from the [mlz brand](https://mlz.no/brand/BRAND.md). |
| **Light and dark** | Follows the system theme, live. The switch in the corner overrides it with the same circular reveal as mlz.no, and picking the system's own theme goes back to following it. Everything honours reduced motion. |
| **No third parties** | The CSP allows the site itself and its own analytics (`t.mlz.no`), nothing else. Fonts are self-hosted. |

## By the numbers

| | |
| --- | --- |
| **Page load** | 23 requests to the site, plus the analytics script and its page view. About 35 KB of compressed content, 19 KB of it the two fonts |
| **JavaScript** | Six ES modules and one blocking theme script, about 640 lines, no framework |
| **Service** | One Go file, about 100 lines |
| **Security headers** | [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory/analyze?host=ip.mlz.no) A+, 135/100 |

## Architecture

```
Browser ──► Firebase Hosting ──► static files from public/
                 │
                 └─ /ip ──► Cloud Run service ip-go (europe-west1)
```

- `theme-init.js` runs in `<head>` before first paint, so a dark page never
  flashes light. `main.js` then fetches the address, fits it to the screen and
  handles copying and updates, with the rest of `public/js/` as small helpers.
- `css/style.css` is the entry point for the styles. `noscript.css` loads only
  when JavaScript is off: it hides the controls and leaves a link to `/ip`.
- Hosting adds the headers and cache policy, and rewrites `/ip` to the service
  ([`server/main.go`](server/main.go)).
- Any other path answers a real 404 whose body, `public/404.html`, only
  redirects to `/`.

## Privacy

The site sets no cookies. Page views, clicks on the mlz.no link and one `copy`
event (plain or CIDR) are counted by
[analytics.mlz.no](https://github.com/martinzachariassen/analytics-mlz-no/blob/main/docs/privacy.md),
which stores no IP address or user agent and tells visitors apart with a hash
that changes every day. The address itself is never sent, and nothing is sent
from `localhost` or `127.0.0.1`.

`/ip` reads your address from the request, writes it back and keeps
nothing: the service doesn't log requests, and Cloud Run's request log for it
is excluded from Cloud Logging ([`infra/run.tf`](infra/run.tf)). Firebase
Hosting has no request logging turned on. No address has been stored in the
project since 4 December 2026, and request logs from before that expire after
30 days. Google, which runs Hosting and Cloud Run, still handles the traffic
under its own terms.

## Development

`mise install` sets up the tools pinned in [`mise.toml`](mise.toml):
[Bun](https://bun.sh), Node.js, Go, Terraform and shellcheck. The Firebase CLI
is a devDependency.

```sh
bun install           # also installs a pre-commit hook that runs lint

bun run dev           # site and /ip with live reload: http://127.0.0.1:5051
bun run dev:server    # only the Go /ip service: http://127.0.0.1:8080/ip
bun run dev:hosting   # the real Hosting emulator: http://127.0.0.1:5050
bun run test:server   # go vet and go test
bun run test:web      # bun test: the DOM-free modules in public/js/
bun run lint          # biome, shellcheck and gofmt, check only
bun run format        # biome and gofmt, writing changes
./scripts/verify.sh   # both test suites, then headers, caching and /ip
```

`bun run dev` serves `public/` with the security headers from `firebase.json`,
so a CSP violation shows up locally, and proxies `/ip` to the Go service as
`203.0.113.42`. Set `DEV_IP` to try another address: `DEV_IP=2001:db8::42` for
the IPv6 layout, `DEV_IP=nope` for the error state. It doesn't copy Hosting's
per-path rules, so check those with `verify.sh` or `bun run dev:hosting`.

Add `?v4`, `?v6` or `?fail` to the page URL to preview the IPv4 layout, the
IPv6 layout or the error state without calling `/ip`.

`verify.sh` starts its own emulator on port 5050, so stop
`bun run dev:hosting` first. With gcloud credentials the emulator would proxy
`/ip` to production, so `/ip` is checked against a local build instead.

The banner, demo and social card are made with the recipes in
[`tools/README.md`](tools/README.md).

```
public/          The site, served as-is: index.html, 404.html, css/, js/, assets/
server/          The /ip service: a standard-library-only Go module for Cloud Run
scripts/         verify.sh, the quality gate for CI and deploys, and dev.js
tests/           Unit tests for public/js, run with bun test (not deployed)
tools/           Recipes for the README images, and the demo recorder (not deployed)
infra/           Terraform for GCP, Hosting, the domain and the GitHub repo
.github/         Workflows, PR and issue templates, Dependabot, README images
firebase.json    Hosting config: rewrites, headers, cache policy, emulator port
```

## CI/CD

| Workflow | Runs on | Does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | PRs | Lint, `verify.sh`, `terraform fmt` and `validate` |
| [`dependency-review.yml`](.github/workflows/dependency-review.yml) | PRs | Blocks direct dependencies and actions with known vulnerabilities. It can't see transitive packages in `bun.lock` |
| [`preview.yml`](.github/workflows/preview.yml) | PRs | Deploys `public/` to a Hosting preview channel that expires after 7 days. Its `/ip` is the production service |
| [`deploy.yml`](.github/workflows/deploy.yml) | Push to `main`, manual | Runs `verify.sh`, deploys the Cloud Run service and Hosting, then smoke-tests production |
| [`scorecard.yml`](.github/workflows/scorecard.yml) | Push to `main`, weekly, manual | Runs [OpenSSF Scorecard](https://scorecard.dev) and publishes the result to code scanning and the public Scorecard API |

Fork and Dependabot PRs skip the preview, and a skipped check counts as
passing. Update a Dependabot branch by hand (`gh pr update-branch`) to give it
a real preview before merging.

The Google Cloud and GitHub setup is Terraform, applied by hand: see
[`infra/README.md`](infra/README.md).

**Rolling back.** Revert the PR; the deploy that follows restores both parts.
If that is too slow:

- Hosting: roll back to an earlier release under Hosting in the
  [Firebase console](https://console.firebase.google.com/project/what-is-my-ip-f7210/hosting).
- Cloud Run: send traffic to an earlier revision. New deploys get no traffic
  until you undo it with `--to-latest`.

  ```sh
  gcloud run revisions list --service ip-go --region europe-west1
  gcloud run services update-traffic ip-go --region europe-west1 --to-revisions REVISION=100
  gcloud run services update-traffic ip-go --region europe-west1 --to-latest
  ```

## Troubleshooting

- **The page says "no route · can't see you from here"**: the `/ip` request
  failed or timed out (after 15 seconds). Reload, or try
  `curl https://ip.mlz.no/ip` to see whether the endpoint answers.
- **It shows IPv6 when you expected IPv4, or the other way round**: the site
  has both A and AAAA records, so you get whichever your network prefers. Use
  `curl -4` or `curl -6` to ask for one.
- **The address didn't change after you switched network**: a new check can
  take up to 10 seconds to start. If it failed, switch away and back, or
  reload.

Still stuck? [Open an issue](https://github.com/martinzachariassen/ip-mlz-no/issues/new/choose).

## Contributing

This is a personal project, so new features are unlikely to be merged, but bug
reports and small fixes are welcome as an issue or a pull request.
`bun run lint` and `./scripts/verify.sh` must pass, commits must be signed, and
PRs are squash-merged.

## Security

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/martinzachariassen/ip-mlz-no/security/advisories/new),
not in a public issue. [`SECURITY.md`](SECURITY.md) says what is in scope and
what is known and accepted.

## License

[MIT](LICENSE)
