resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"
  description               = "OIDC federation for GitHub Actions workflows"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub Actions OIDC"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }

  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository"          = "assertion.repository"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner"    = "assertion.repository_owner"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
    # The sub claim carries the environment only for jobs that name one, and
    # always ends with it; the environment claim itself is absent otherwise.
    "attribute.deploy_target" = "assertion.sub.endsWith(':environment:production') && assertion.ref == 'refs/heads/main' ? 'production' : assertion.sub.endsWith(':environment:preview') && assertion.event_name == 'pull_request' ? 'preview' : 'none'"
  }

  # Numeric IDs, not names: a rename broke every deploy once.
  attribute_condition = "assertion.repository_id == '${github_repository.this.repo_id}' && assertion.repository_owner_id == '${data.github_user.owner.id}'"
}

resource "google_service_account" "deploy" {
  account_id   = "gh-deploy"
  display_name = "GitHub Actions deployer"
  description  = "Production deploys from main: Cloud Run and Firebase Hosting."
}

locals {
  deploy_roles = toset([
    "roles/artifactregistry.writer",
    "roles/cloudbuild.builds.editor",
    "roles/firebasehosting.admin",
    "roles/run.admin",
    "roles/serviceusage.serviceUsageConsumer",
  ])
}

resource "google_project_iam_member" "deploy" {
  for_each = local.deploy_roles

  project = google_project.this.project_id
  role    = each.value
  member  = google_service_account.deploy.member
}

# gcloud run deploy --source uploads to a run-sources-* bucket it created;
# the condition keeps the state bucket out of reach.
resource "google_project_iam_member" "deploy_run_sources" {
  project = google_project.this.project_id
  role    = "roles/storage.admin"
  member  = google_service_account.deploy.member

  condition {
    title      = "run-sources buckets"
    expression = "resource.name.startsWith('projects/_/buckets/run-sources-${var.project_id}-')"
  }
}

# gcloud finds that bucket by listing, a project-level permission no bucket
# condition can match. This role reads bucket metadata, not objects.
resource "google_project_iam_member" "deploy_list_buckets" {
  project = google_project.this.project_id
  role    = "roles/storage.bucketViewer"
  member  = google_service_account.deploy.member
}

resource "google_service_account_iam_member" "deploy_act_as_runtime" {
  service_account_id = google_service_account.ip_runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deploy.member
}

resource "google_service_account_iam_member" "deploy_act_as_builder" {
  service_account_id = google_service_account.ip_build.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deploy.member
}

# Cloud Build runs source deploys as the Compute Engine default account, and
# submitting a build needs actAs on it.
resource "google_service_account_iam_member" "deploy_act_as_build" {
  service_account_id = "projects/${google_project.this.project_id}/serviceAccounts/${google_project.this.number}-compute@developer.gserviceaccount.com"
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deploy.member
}

resource "google_service_account_iam_member" "deploy_wif" {
  service_account_id = google_service_account.deploy.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.deploy_target/production"
}

resource "google_service_account" "preview" {
  account_id   = "gh-preview"
  display_name = "GitHub Actions preview deployer"
  description  = "Firebase Hosting preview channels for pull requests."
}

locals {
  # Hosting checks that the /ip rewrite's Cloud Run service exists.
  preview_roles = toset([
    "roles/firebasehosting.admin",
    "roles/run.viewer",
    "roles/serviceusage.serviceUsageConsumer",
  ])
}

resource "google_project_iam_member" "preview" {
  for_each = local.preview_roles

  project = google_project.this.project_id
  role    = each.value
  member  = google_service_account.preview.member
}

resource "google_service_account_iam_member" "preview_wif" {
  service_account_id = google_service_account.preview.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.deploy_target/preview"
}
