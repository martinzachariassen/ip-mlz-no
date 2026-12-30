data "github_user" "owner" {
  username = var.github_owner
}

resource "github_repository" "this" {
  name         = var.github_repo
  description  = "What is my IP? Shows your public IPv4 or IPv6 address in large type, or plain text for scripts with curl https://ip.mlz.no/ip. Firebase Hosting, a tiny Go service on Cloud Run, Mozilla Observatory A+."
  homepage_url = "https://${var.domain}"
  visibility   = "public"
  topics = [
    "cloud-run", "curl", "firebase", "firebase-hosting", "go", "golang",
    "google-cloud-run", "ip-address", "ip-lookup", "ipv4", "ipv6",
    "javascript", "public-ip", "serverless", "static-site", "terraform",
    "what-is-my-ip", "whatismyip",
  ]

  has_issues      = true
  has_projects    = false
  has_wiki        = false
  has_discussions = false

  allow_merge_commit     = false
  allow_squash_merge     = true
  allow_rebase_merge     = false
  allow_auto_merge       = true
  allow_update_branch    = true
  delete_branch_on_merge = true

  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"
  merge_commit_title          = "MERGE_MESSAGE"
  merge_commit_message        = "PR_TITLE"

  security_and_analysis {
    secret_scanning {
      status = "enabled"
    }
    secret_scanning_push_protection {
      status = "enabled"
    }
  }

  archive_on_destroy = true

  lifecycle {
    prevent_destroy = true
  }
}

resource "github_repository_vulnerability_alerts" "this" {
  repository = github_repository.this.name
  enabled    = true
}

resource "github_actions_repository_permissions" "this" {
  repository           = github_repository.this.name
  enabled              = true
  allowed_actions      = "all"
  sha_pinning_required = true
}

resource "github_actions_variable" "wif_provider" {
  repository    = github_repository.this.name
  variable_name = "GCP_WORKLOAD_IDENTITY_PROVIDER"
  value         = google_iam_workload_identity_pool_provider.github.name
}

resource "github_repository_environment" "this" {
  for_each = toset(["preview", "production"])

  repository  = github_repository.this.name
  environment = each.value

  dynamic "deployment_branch_policy" {
    for_each = each.value == "production" ? [1] : []
    content {
      protected_branches     = false
      custom_branch_policies = true
    }
  }
}

resource "github_repository_environment_deployment_policy" "production_main" {
  repository     = github_repository.this.name
  environment    = github_repository_environment.this["production"].environment
  branch_pattern = "main"
}

resource "github_actions_environment_variable" "deploy_sa" {
  for_each = {
    preview    = google_service_account.preview.email
    production = google_service_account.deploy.email
  }

  repository    = github_repository.this.name
  environment   = github_repository_environment.this[each.key].environment
  variable_name = "GCP_SERVICE_ACCOUNT"
  value         = each.value
}

resource "github_repository_ruleset" "main" {
  name        = "main-protection-solo"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }

  bypass_actors {
    actor_id    = 5 # built-in "Admin" repository role
    actor_type  = "RepositoryRole"
    bypass_mode = "pull_request"
  }

  rules {
    deletion                = true
    non_fast_forward        = true
    required_linear_history = true
    required_signatures     = true

    pull_request {
      required_approving_review_count   = 0
      dismiss_stale_reviews_on_push     = true
      require_code_owner_review         = false
      require_last_push_approval        = false
      required_review_thread_resolution = true
      allowed_merge_methods             = ["squash"]
    }

    required_status_checks {
      strict_required_status_checks_policy = true

      # integration_id stops other apps satisfying a check by posting its name.
      dynamic "required_check" {
        for_each = toset([
          "build",
          "terraform",
          "review dependencies",
          "deploy-preview",
        ])
        content {
          context        = required_check.value
          integration_id = 15368 # GitHub Actions
        }
      }
    }
  }
}

resource "github_repository_ruleset" "release_tags" {
  name        = "release-tags"
  repository  = github_repository.this.name
  target      = "tag"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["refs/tags/v*"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    update           = true
    non_fast_forward = true
  }
}

import {
  to = github_actions_repository_permissions.this
  id = var.github_repo
}

import {
  to = github_repository_ruleset.release_tags
  id = "${var.github_repo}:29826305"
}
