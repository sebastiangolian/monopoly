# Contributor instructions

## Application versioning

- `package.json` is the single source of truth for the application version; `package-lock.json` is kept in sync by automation.
- **Do not edit either version field by hand.** Do not add a per-commit version-bump hook.
- Version bumps are performed by the GitHub Actions workflow after a pull request targeting `main` is merged. Keep pull request titles in Conventional Commits format because the workflow classifies the bump from the title and description.
- `feat:` bumps the minor version; `feat!:` or a `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer bumps the major version; all other types (including `fix:`, `docs:` and `chore:`) bump the patch version.
- The post-merge workflow commits the synchronized manifest update directly to `main`. This is intentional for a feature-branch/PR workflow: it avoids multiple bumps per PR and conflicts between parallel PR branches.
- Read the README **Versioning** section for the complete process and rationale.
