# Versioning strategy decision

## Decision

Bump the application version in GitHub Actions after a pull request is merged into `main`, rather than using a local `post-commit` hook.

The workflow will derive the version increment from the merged pull request's Conventional Commit title and update the version in `package.json` (and the lockfile) once per merged pull request.

## Why CI-based versioning

This repository uses feature branches and pull requests, often with multiple pull requests in flight at the same time. A local post-commit hook would amend every developer commit and change `package.json` repeatedly on each feature branch. Parallel pull requests would consequently carry competing version changes and create avoidable merge conflicts.

Bumping once after merge avoids version changes on feature branches and gives each merged pull request one deterministic version increment. Pull requests are expected to use squash merging, with the squash/PR title following Conventional Commits; this provides one meaningful commit message for the versioning rules.

## Version increment rules

- `feat!:` or a `BREAKING CHANGE` footer: increment the major version.
- `feat:`: increment the minor version.
- Any other Conventional Commit type (including `fix:`, `docs:` and `chore:`): increment the patch version.

## Operational notes

The version in `package.json` remains the single source of truth. The post-merge workflow will write the incremented version back to the repository before building/deploying the app. No local Git hook or per-clone hook setup is required.

This decision is specific to the repository's pull-request workflow and intentionally differs from my-scheduler's per-commit `post-commit` approach.
