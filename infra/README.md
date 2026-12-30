# infra/

Everything about how ip.mlz.no is *set up* in Google Cloud and GitHub,
written down as Terraform: the project, its APIs, Firebase Hosting and the
custom domain, the keyless deploy login (Workload Identity Federation), the
production and preview deploy service accounts and their roles, the
accounts the `/ip`
service is built and run as, the exclusion that keeps its request log (and so callers'
addresses) out of Cloud Logging, the cleanup policy of the registry its
images are pushed to, and the repository's
settings, variables, environments and branch rules.

If it's in this folder, change it here and not in a console. A click in the
console shows up as drift in the next `terraform plan`.

## What is *not* here, and why

The rule: Terraform owns what describes the setup and changes rarely.
`gcloud run deploy` and `firebase deploy` own what ships on every merge.

| Not in Terraform | Where it lives instead |
|---|---|
| The `/ip` service's code and runtime settings | `server/` and the `gcloud run deploy` flags in `deploy.yml` |
| Hosting content, headers, cache rules, rewrites | `public/` and `firebase.json`, deployed by `deploy.yml` |
| The images in `cloud-run-source-deploy`, and the `run-sources-*` bucket | Created by `gcloud run deploy --source`. Terraform only owns the registry itself and its cleanup policy, which keeps the 10 newest images |
| Google-managed service agents, default service accounts, the APIs GCP enables by default | Owned by Google; managing them adds noise and no control |
| The monthly budget alert | Set in the GCP console, so the amount stays out of the public repo |
| DNS records for `ip.mlz.no` | Managed outside Terraform. `terraform output dns_records` shows what Hosting expects |

## Reading the files

Each file covers one topic. A good reading order:

1. `versions.tf`: Terraform and provider versions, and where state is kept.
2. `variables.tf`: names and IDs, defined once.
3. `project.tf`: the project, Firebase, APIs.
4. `wif.tf`: how GitHub Actions logs in to GCP without a key, and which jobs
   get which account. This is the part that broke when the repo was renamed.
5. `run.tf`, `hosting.tf`, `github.tf`, `state.tf`.
6. `providers.tf` and `outputs.tf`: provider settings, and the DNS records
   Hosting expects.

Things worth knowing when reading:

- **References.** A reference like `google_service_account.deploy.email` means
  "the email of the service account declared in this folder". Terraform uses
  references to order its work, and they keep values from drifting apart. The
  repo ID in the WIF condition comes from `github_repository.this`. The GitHub
  variables come from the GCP resources.
- **`for_each`** creates one instance per item in a set. That's how the deploy
  roles and the API list each stay a single readable list.
- **Who gets which account.** `attribute.deploy_target` in `wif.tf` is
  `production` only for a job in the `production` environment on `main`, and
  `preview` only for a `pull_request` job in the `preview` environment.
  `gh-deploy` (Cloud Run, Hosting) is bound to the first, `gh-preview`
  (Hosting, plus read-only Cloud Run) to the second. Each environment's `GCP_SERVICE_ACCOUNT`
  variable (`github.tf`) tells the workflow which one to ask for, and the
  `production` environment only accepts runs from `main`.
- **`prevent_destroy`** marks resources that must never be deleted: the
  project, the repository and the state bucket. Terraform refuses to plan a
  destroy for them.

## Daily use

You need `gcloud` logged in as the project owner and `gh` logged in to
GitHub. Terraform itself comes from `mise.toml`.

```sh
# Credentials only live in the shell session. Nothing is written to disk.
export GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)"
export GITHUB_TOKEN="$(gh auth token)"

terraform -chdir=infra init     # once per checkout
terraform -chdir=infra plan     # what would change? (read-only)
terraform -chdir=infra apply    # shows the plan again and asks before changing anything
```

The Google token expires after an hour. Re-run the export if you get a 401.

Apply is run by hand, not in CI. CI only runs `fmt` and `validate` (the
`terraform` check). Running apply in CI would require giving the deploy
service account rights to change IAM, so it could grant itself anything.

## First-time setup (done once)

Terraform can't store its state in a bucket that doesn't exist yet, so the
state bucket was created by hand, then imported once. `state.tf` has owned its
settings since. To rebuild from scratch, create and import it again:

```sh
gcloud storage buckets create gs://what-is-my-ip-f7210-tfstate \
  --location=europe-west1 --uniform-bucket-level-access \
  --public-access-prevention \
  --project=what-is-my-ip-f7210
terraform -chdir=infra init
terraform -chdir=infra import google_storage_bucket.tfstate what-is-my-ip-f7210-tfstate
```

The rest of the setup was adopted into Terraform with one-off `import`
blocks, which have since been removed.
