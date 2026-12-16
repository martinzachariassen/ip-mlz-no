<p align="center">
  <a href="https://ip.mlz.no">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png" />
      <img src=".github/assets/banner-light.png" alt="The site showing the documentation address 203.0.113.42 in large type, the hint &quot;press C to copy plain · R for CIDR&quot; beneath it, and a footer link to mlz.no" width="100%" />
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/ci.yml"><img src="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/deploy.yml"><img src="https://github.com/martinzachariassen/ip-mlz-no/actions/workflows/deploy.yml/badge.svg" alt="Deploy"></a>
  <a href="https://github.com/martinzachariassen/ip-mlz-no/releases/latest"><img src="https://img.shields.io/github/v/release/martinzachariassen/ip-mlz-no" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/martinzachariassen/ip-mlz-no" alt="License: MIT"></a>
  <a href="https://developer.mozilla.org/en-US/observatory/analyze?host=ip.mlz.no"><img src="https://img.shields.io/badge/Mozilla_Observatory-A%2B-brightgreen" alt="Mozilla Observatory: A+"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/martinzachariassen/ip-mlz-no"><img src="https://api.scorecard.dev/projects/github.com/martinzachariassen/ip-mlz-no/badge" alt="OpenSSF Scorecard"></a>
</p>

<p align="center">
  <a href="https://ip.mlz.no"><b>Live site</b></a>
  &nbsp;·&nbsp;
  <a href="#design-decisions"><b>Design decisions</b></a>
  &nbsp;·&nbsp;
  <a href="#usage"><b>Usage</b></a>
  &nbsp;·&nbsp;
  <a href="#development"><b>Development</b></a>
  &nbsp;·&nbsp;
  <a href="#cicd"><b>Deploys</b></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

A minimal "what is my IP" site, live at [ip.mlz.no](https://ip.mlz.no). It
shows your public IPv4 or IPv6 address in large type, copies it on click, and
serves it as plain text at `/ip`.

It is a static frontend on Firebase Hosting plus one small Go service on Cloud
Run, with no frontend build step. Because the only per-request code is the
`/ip` handler, the hardening (CSP, HSTS, cache policy) lives in
[`firebase.json`](firebase.json), and a script proves it takes effect. The
address in the banner is [RFC 5737](https://www.rfc-editor.org/rfc/rfc5737)
documentation space, not a real one.

## Design decisions

- **Static files and one small service, not a framework.** The page is plain
  HTML, CSS and ES modules served as-is, so there is no build to break and
  what's in `public/` is exactly what ships. Only reading the caller's address
  has to run per request, and that is about 110 lines of Go.
- **Go on Cloud Run behind Hosting, not Hosting alone.** Static hosting can't
  see the client's address; a Hosting rewrite to Cloud Run can, on the same
  origin, so the page needs no other origin to learn it. The service uses only Go's standard
  library, so there are no dependencies to patch.
- **A cost ceiling, not a rate limiter.** `--max-instances 1` and a 10 second
  timeout bound the worst-case bill. A rate limiter needs shared state or a
  paid WAF, which would cost more than the abuse it stops. The trade-off is
  that a flood slows `/ip` for everyone, not only for whoever sends it.
- **Validate the address, don't trust the proxy chain.** The raw Cloud Run
  URL is public, and there `X-Forwarded-For` is whatever the caller sends. The
  service parses it with `net/netip` and refuses anything that isn't an
  address, so a spoofed value can only mislead the person who sent it.
- **Headers as config, proven by one script.** Security headers and cache
  rules live in [`firebase.json`](firebase.json).
  [`scripts/verify.sh`](scripts/verify.sh) boots the emulator and asserts
  them, and CI, the deploy job and a local run all execute that same file, so
  a pass means the same thing everywhere.
- **No keys and no standing rights.** GitHub logs in to Google Cloud through
  Workload Identity Federation, matched on the repository's numeric ID so a
  rename can't break it. Only the `production` environment on `main` gets the
  deploy account, and PR previews get a second account that can only touch
  Hosting and read Cloud Run. Neither can change project IAM, so Terraform is applied by hand,
  and the service runs as an account with no roles at all.
- **Count visits, store no one.** Visits and clicks go to my own cookie-free
  [analytics.mlz.no](https://github.com/martinzachariassen/analytics-mlz-no),
  which keeps no address, and the service's request log is excluded from Cloud
  Logging. See [Privacy](#privacy).

## What's in it

| | |
| --- | --- |
| **One click to copy** | Click, tap or press **C** to copy the address, **R** for a CIDR (`/32` or `/128`). |
| **Fitted type** | IPv4 and IPv6 are sized to fit any screen, and a long IPv6 address wraps onto two lines on a phone. |
| **Follows your network** | Turn on a VPN and the address scrambles to the new one. The page checks again when the tab regains focus or the network changes, never on a timer. The tab title shows the address. |
| **Plain text too** | `curl ip.mlz.no/ip` returns the bare address, never cached. |
| **mlz brand** | Colours (brand v2), type, icons and the rise entrance come from the [mlz brand](https://mlz.no/brand/BRAND.md). |
| **Light and dark** | Follows the system theme, live. The switch in the corner overrides it with the same circular reveal as mlz.no, and picking the system's own theme goes back to following it. Everything honours reduced motion. |
| **No third parties** | The CSP allows the site itself and its own cookie-free analytics (`t.mlz.no`), nothing else. Fonts are self-hosted. Verified by [`scripts/verify.sh`](scripts/verify.sh). |
| **Keyless deploys** | Every PR gets a preview, every push to `main` goes to production, and GitHub logs in to Google Cloud with Workload Identity Federation. |
| **Infrastructure as code** | The GCP project, Hosting, the custom domain and the repo settings are Terraform in [`infra/`](infra/README.md). |

## By the numbers

| | |
| --- | --- |
| **Page load** | 22 requests to the site, plus the analytics script and its page view. 33 KB of compressed content, 19 KB of it the two fonts |
| **JavaScript** | Five ES modules and one blocking theme script, about 600 lines, no framework and no build step |
| **Service** | One Go file, about 110 lines, standard library only |
| **Security headers** | [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory/analyze?host=ip.mlz.no) A+, 135/100 |
| **Tests** | 28 checks in `verify.sh` against the real headers, cache rules and service, run by CI and before every deploy, plus unit tests for the service and the page |
| **Cost ceiling** | One Cloud Run instance, 10 second timeout |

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
answers `405`. Use `https://`: plain `http://` gets a redirect rather than the
address.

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

## Architecture

```
Browser ──► Firebase Hosting ──► static files from public/
                 │
                 └─ /ip ──► Cloud Run service ip-go (europe-west1)
```

- `public/index.html` is the page, with styles split by concern in
  `public/css/` (tokens, base, ip-display, meta, footer, theme-toggle, motion) and
  `style.css` as the entry point. `noscript.css` loads only when JavaScript
  is off: it hides the controls and leaves a link to the plain-text `/ip`.
- `theme-init.js` runs in `<head>` before first paint and sets `data-theme`
  from the stored choice or the system, so a dark page never flashes light.
  `theme-toggle.js` is the switch.
- Four more ES modules in `public/js/`: `main.js` fetches and fits the address and
  handles copying and live updates, `format.js` tells IPv4 from IPv6 and
  builds the CIDR (unit-tested in `tests/`), `scramble.js` runs the
  digit-scramble animation, and `clipboard.js` copies with a
  fallback for older browsers.
- Hosting adds the security headers and cache policy
  ([`firebase.json`](firebase.json)) and rewrites `/ip` to the Cloud Run
  service ([`server/main.go`](server/main.go)).
- Any other path answers a real 404 whose body, `public/404.html`, only
  redirects to `/`. There is no separate not-found page.

The service reads the caller's address from `X-Forwarded-For` and only
echoes it back if it parses as an IP address. An IPv4-mapped IPv6 address is
reported as the IPv4 it carries. Because every `/ip` request reaches the
service, it is the one part of the site with a per-request cost. That cost is
bounded by `--max-instances 1`, a 10 second timeout and a budget alert
set in the GCP console. There is no rate limiter. The service
runs as its own service account with no roles
([`infra/run.tf`](infra/run.tf)), not as the project's default account.

The raw Cloud Run URL is also reachable and its `X-Forwarded-For` is
caller-controlled. A request that spoofs it only changes what that caller is
told about themselves. Through Hosting, Google's front end sets the header, so
the address the page shows is the real one.

## Privacy

The site sets no cookies. Page views and one `copy` event (plain or CIDR) are
counted by
[analytics.mlz.no](https://github.com/martinzachariassen/analytics-mlz-no/blob/main/docs/privacy.md),
which stores no IP address or user agent and tells visitors apart with a hash
that changes every day. The address itself is never sent, and nothing is sent
from `localhost` or `127.0.0.1`.

`/ip` reads your address from the request, writes it back and keeps
nothing: the service doesn't log requests, and Cloud Run's request log for it
is excluded from Cloud Logging ([`infra/run.tf`](infra/run.tf)). Firebase
Hosting has no request logging turned on. No address has been stored in the
project since 4 December 2026; request logs from before that expire after 30
days. Google, which runs Hosting and Cloud Run, still handles the traffic
under its own terms.

## Development

Requires [Bun](https://bun.sh), Node.js 26 and Go 1.27. All are pinned in
[`mise.toml`](mise.toml), so `mise install` sets them up. The Firebase CLI is a
devDependency. `server/` is a standard-library-only Go module.

```sh
bun install

bun run dev           # site and /ip with live reload: http://127.0.0.1:5051
bun run dev:server    # only the Go /ip service: http://127.0.0.1:8080/ip
bun run dev:hosting   # the real Hosting emulator: http://127.0.0.1:5050
bun run test:server   # go vet and go test
bun run test:web      # bun test: the address helpers in public/js/format.js
bun run lint          # biome ci . and a gofmt check
bun run format        # biome check --write . and gofmt -w
./scripts/verify.sh   # runs both test suites, boots the emulator, asserts the contract
```

`bun run dev` is [`scripts/dev.js`](scripts/dev.js), a small Bun server with
no dependencies. It serves `public/` with the site's security headers from
`firebase.json` (so a CSP violation shows up locally), minus HSTS and
`upgrade-insecure-requests`, which only make sense over https. It never caches, and
proxies `/ip` to the Go service, which it builds and runs on a free loopback
port (`LISTEN_HOST=127.0.0.1`; in production it listens on all interfaces).
The proxy sets `X-Forwarded-For` the way Hosting does, to a documentation
address (`203.0.113.42`) instead of the loopback one, so the page behaves as
in production. Pick another with `DEV_IP`, e.g. `DEV_IP=2001:db8::42` for the
IPv6 layout or `DEV_IP=nope` for the error state.
Saving a stylesheet in `public/css/` swaps the styles in place, so the
address and theme stay put; any other file in `public/` reloads the
page, and a `.go` file rebuilds and restarts the service first. Every
request is logged with its status and time.
It doesn't copy Hosting's per-path rules, so check those with `verify.sh` or
`bun run dev:hosting` (port 5050, because macOS holds 5000 for AirPlay).

Add `?v4`, `?v6` or `?fail` to the page URL to preview the IPv4 layout, the
IPv6 layout or the error state without calling `/ip`.

[`scripts/verify.sh`](scripts/verify.sh) runs the Go and JavaScript tests,
then checks the security headers, cache rules, the redirect for unknown paths
and the `/ip` contract. With gcloud credentials the Hosting emulator would
proxy `/ip` to the production Cloud Run service, so `/ip` is checked against
a local build of the Go service instead. It is the quality gate: CI and the
deploy job run the same file. Stop `bun run dev:hosting` first: `verify.sh`
starts its own emulator on port 5050 and refuses to run if the port is
taken. A pre-commit hook, installed by `bun install`, runs `bun run lint`,
which also checks `gofmt`.

<details>
<summary><strong>Social card</strong></summary>

`public/assets/social/og.png` (the 1200×630 Open Graph image) is rendered from
[`tools/og/og.html`](tools/og/og.html) using the site's tokens and fonts (light
theme). Regenerate it whenever those or the hint text change:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 &   # serve the repo root
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --hide-scrollbars --window-size=1200,630 --force-device-scale-factor=1 \
  --virtual-time-budget=4000 --screenshot=public/assets/social/og.png \
  http://127.0.0.1:8765/tools/og/og.html
kill %1
```

</details>

<details>
<summary><strong>README banner</strong></summary>

The banner at the top of this file is a screenshot of the page with the
`?v4` documentation address in each theme, kept in `.github/assets/` so it is
not deployed. Retake it after a visible change to the page:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory public &
for theme in light:1 dark:0; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
    --hide-scrollbars --window-size=1280,720 --force-device-scale-factor=2 \
    --force-prefers-reduced-motion \
    --blink-settings=preferredColorScheme=${theme#*:} \
    --virtual-time-budget=4000 \
    --screenshot=.github/assets/banner-${theme%:*}.png "http://127.0.0.1:8766/?v4"
done
kill %1
```

`--force-prefers-reduced-motion` skips the scramble animation and the rise
entrance.

</details>

<details>
<summary><strong>README demo</strong></summary>

The animation under [Usage](#usage) is recorded from the page with the `?v4`
documentation address, one GIF per theme, by
[`tools/demo/record.js`](tools/demo/record.js). It drives headless Chrome over
the DevTools protocol, presses the shortcuts and encodes the frames with
`ffmpeg`, so it needs Chrome and `ffmpeg` (`brew install ffmpeg`). Retake it
after a visible change to the page:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory public &
for theme in light dark; do
  bun tools/demo/record.js "http://127.0.0.1:8766/?v4" ".github/assets/demo-$theme.gif" "$theme"
done
kill %1
```

</details>

<details>
<summary><strong>Project layout</strong></summary>

```
public/          The site, served as-is: index.html, 404.html, css/, js/, assets/
server/          The /ip service: a standard-library-only Go module for Cloud Run
scripts/         verify.sh, the quality gate for CI and deploys, and dev.js
tests/           Unit tests for public/js, run with bun test (not deployed)
tools/og/        Source page for the social card (not deployed)
tools/demo/      Records the README demo GIFs (not deployed)
infra/           Terraform for GCP, Hosting, the domain and the GitHub repo
.github/         Workflows, PR and issue templates, Dependabot, the README banner and demo
firebase.json    Hosting config: rewrites, headers, cache policy, emulator port
```

</details>

## CI/CD

| Workflow | Runs on | Does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | PRs and pushes to `main` | Lint, `verify.sh`, `terraform fmt` and `validate` |
| [`dependency-review.yml`](.github/workflows/dependency-review.yml) | PRs | Blocks dependencies with known vulnerabilities |
| [`preview.yml`](.github/workflows/preview.yml) | PRs | Deploys `public/` to a Hosting preview channel that expires after 7 days |
| [`deploy.yml`](.github/workflows/deploy.yml) | Push to `main`, manual | Runs `verify.sh`, then deploys the Cloud Run service and Hosting |
| [`gcp-auth-check.yml`](.github/workflows/gcp-auth-check.yml) | Weekly, manual | Read-only check that the GCP login still works |
| [`scorecard.yml`](.github/workflows/scorecard.yml) | Push to `main`, weekly, manual | Runs [OpenSSF Scorecard](https://scorecard.dev) and publishes the result to code scanning and the public Scorecard API |

Workflows authenticate to Google Cloud with Workload Identity Federation, so
the repository stores no long-lived credentials. The production account is
only handed to jobs in the `production` environment on `main`, and previews
use a separate account limited to Firebase Hosting and read-only Cloud Run. Fork and Dependabot PRs
skip the preview because GitHub gives them no OIDC token.

## Infrastructure

The Google Cloud and GitHub setup is Terraform in [`infra/`](infra/): the
project and its APIs, Hosting and the custom domain, the deploy logins and
their roles, the service's runtime account, the exclusion that keeps its request log
out of Cloud Logging, and the repository settings
and branch ruleset. The service and the site content are not in Terraform.
They ship from `deploy.yml`, with Cloud Build and `firebase deploy`. `plan`
and `apply` are run by hand, so the deploy account never needs rights to
change IAM. See [`infra/README.md`](infra/README.md).

## Troubleshooting

- **The page says "no route · can't see you from here"**: the `/ip` request
  failed or timed out (after 15 seconds). Reload, or try
  `curl https://ip.mlz.no/ip` to see whether the endpoint answers.
- **It shows IPv6 when you expected IPv4, or the other way round**: the site
  has both A and AAAA records, so you get whichever your network prefers. Use
  `curl -4` or `curl -6` to ask for one.
- **`curl ip.mlz.no/ip` prints HTML or a redirect**: use `https://`. Plain
  `http://` is redirected.
- **The address didn't change after you switched network**: the page
  re-checks when the tab regains focus or the network changes, at most every
  10 seconds. Switch away and back, or reload.

Still stuck? [Open an issue](https://github.com/martinzachariassen/ip-mlz-no/issues/new/choose).

## Contributing

This is a personal project, so new features are unlikely to be merged, but bug
reports and small fixes are welcome as an issue or a pull request.

- `bun run lint` and `./scripts/verify.sh` must pass.
- Commits must be signed. `main` requires linear history, and PRs are squashed
  or rebased.

## Security

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/martinzachariassen/ip-mlz-no/security/advisories/new),
not in a public issue. [`SECURITY.md`](SECURITY.md) says what is in scope and
what is known and accepted.

## License

[MIT](LICENSE)
