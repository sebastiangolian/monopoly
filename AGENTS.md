# Contributor instructions

## Application versioning

- The `version` field in `package.json` is the single source of truth for the application version.
- **Never manually edit the application version** in `package.json` or the corresponding version metadata in `package-lock.json`.
- Do not add a local post-commit version-bumping hook. The GitHub Actions deployment workflow increments the version after a pull request is merged into `main`, based on the Conventional Commit pull request title.
- Use Conventional Commit pull request titles: breaking changes (`feat!:` or a `BREAKING CHANGE:` footer) increment the major version; `feat:` increments the minor version; all other types increment the patch version.
- Keep version injection through Vite's `__APP_VERSION__` and `__APP_COMMIT_SHA__` definitions. Do not hardcode the application version in UI components or saved-game code.
- If changing the versioning workflow or bumping rules, update the tests and the README's **Versioning** section together.
