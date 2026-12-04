resource "google_service_account" "ip_runtime" {
  account_id   = "ip-go-runtime"
  display_name = "ip-go Cloud Run runtime"
  description  = "Identity of the /ip service. Has no roles: the service calls no Google APIs."
}

resource "google_logging_project_exclusion" "ip_requests" {
  name        = "ip-go-requests"
  description = "Keeps the /ip request log, and with it every caller's address, out of Cloud Logging."
  filter      = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"ip-go\" AND log_id(\"run.googleapis.com/requests\")"
}
