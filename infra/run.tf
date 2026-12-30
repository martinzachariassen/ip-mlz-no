resource "google_service_account" "ip_runtime" {
  account_id   = "ip-go-runtime"
  display_name = "ip-go Cloud Run runtime"
  description  = "Identity of the /ip service. Has no roles: the service calls no Google APIs."
}

resource "google_service_account" "ip_build" {
  account_id   = "ip-go-build"
  display_name = "ip-go Cloud Run builder"
  description  = "Builds the /ip service from source in Cloud Build."
}

resource "google_project_iam_member" "build" {
  for_each = toset([
    "roles/artifactregistry.writer",
    "roles/logging.logWriter",
  ])

  project = google_project.this.project_id
  role    = each.value
  member  = google_service_account.ip_build.member
}

# roles/run.builder would also read the Terraform state bucket.
resource "google_project_iam_member" "build_run_sources" {
  project = google_project.this.project_id
  role    = "roles/storage.objectViewer"
  member  = google_service_account.ip_build.member

  condition {
    title      = "run-sources buckets"
    expression = "resource.name.startsWith('projects/_/buckets/run-sources-${var.project_id}-')"
  }
}

resource "google_logging_project_exclusion" "ip_requests" {
  name        = "ip-go-requests"
  description = "Keeps the /ip request log, and with it every caller's address, out of Cloud Logging."
  filter      = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"ip-go\" AND log_id(\"run.googleapis.com/requests\")"
}
