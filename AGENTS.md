# Contributor instructions

## Application versioning

- `package.json` is the single source of truth for the application version; `package-lock.json` is kept in sync by automation.
- **Do not edit either version field by hand.** Do not add a per-commit version-bump hook.
- Version bumps are performed by the GitHub Actions workflow after a pull request targeting `main` is merged. Keep pull request titles in Conventional Commits format because the workflow classifies the bump from the title and description.
- `feat:` bumps the minor version; `feat!:` or a `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer bumps the major version; all other types (including `fix:`, `docs:` and `chore:`) bump the patch version.
- The post-merge workflow commits the synchronized manifest update directly to `main`. This is intentional for a feature-branch/PR workflow: it avoids multiple bumps per PR and conflicts between parallel PR branches.
- Read the README **Versioning** section for the complete process and rationale.

## Working without a browser

Most changes here are made by an agent that edits files through GitHub and cannot run the app or the tests. CI is its only feedback, so:

- **Look before you change.** When a browser test fails, CI prints `CI-SCREENSHOT: <url>` lines in the job log. Each one is a public screenshot of the page at the moment the test failed. Open them and look at what is actually on screen before changing code.
- **Fix the rule that is there; do not stack overrides.** Before changing a style, search `src/index.css` for every rule that sets that property on the element (including container and media queries and rules for the same selector further down the file). Change that rule, and delete rules your change replaces. Do not append a new block at the end of the file that overrides earlier ones: later layers silently override fixes, which is how the side-space labels of Stage 47 needed three pull requests.
- **One layout for every screen.** Phones, tablets and computers share one layout: upright, the board above the panel; on its side, the board beside it. Its rules are in `src/phone.css`, loaded after `src/index.css` (rules only for low screens end at `500px` high). Change them there, and when one replaces a rule in `src/index.css`, delete the old one. Ask for touch with `isTouchDevice()`, not with the size of the screen.
- **Make failures measurable.** A layout assertion must print what it measured, such as sizes, positions and the element's name, in its failure message. `Expected: true, Received: false` gives the next attempt nothing to work with.
- **Test the issue, not more.** New tests check the issue's acceptance criteria. Do not add assertions stricter than the issue asks for.
- **Say when a criterion cannot be met.** If a criterion is impossible, for example text that cannot fit its space at the required font size, say so in the pull request and in your reply, with the numbers. Do not keep iterating on it.
- **One change per fix attempt.** When a fix did not help and the failure is unchanged, the edited code does not affect what the test measures: find out why first.
