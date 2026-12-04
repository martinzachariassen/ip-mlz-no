# Security policy

## Reporting a vulnerability

Report it privately through
[GitHub security advisories](https://github.com/martinzachariassen/ip-mlz-no/security/advisories/new).
Please don't open a public issue.

Include what you found, how to reproduce it and what an attacker could do with
it. This is a personal project, so replies are best effort, usually within a
few days.

## Supported versions

Only what runs at [ip.mlz.no](https://ip.mlz.no), which is always the latest
commit on `main`. Older releases are not patched.

## Scope

In scope:

- The site at `https://ip.mlz.no`, including its headers and cache policy
  ([`firebase.json`](firebase.json)).
- The `/ip` service ([`server/`](server/)).
- The deploy pipeline and cloud setup in this repository
  ([`.github/workflows/`](.github/workflows/), [`infra/`](infra/)), for
  example a way to deploy, read secrets or change IAM without being a
  maintainer.

Known and accepted, so not a vulnerability:

- **X-Forwarded-For on the raw Cloud Run URL.** The service's `*.run.app` URL
  is reachable directly, and there `X-Forwarded-For` is caller-controlled. A
  spoofed value only changes what that caller is told about themselves, and
  anything that doesn't parse as an IP address is refused. Through
  `ip.mlz.no`, Google's front end sets the header.
- **No rate limiter.** Cost is capped by a single Cloud Run instance with a
  10 second timeout. Load or denial-of-service tests are out of scope; please
  don't run them.
- Findings from automated scanners without a demonstrated impact, and missing
  headers that don't apply to a site with no cookies, forms or third-party
  content.
- Other sites under `mlz.no`.
