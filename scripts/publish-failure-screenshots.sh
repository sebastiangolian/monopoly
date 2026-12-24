#!/usr/bin/env bash
# Publishes the screenshots of failed Playwright tests to the `ci-screenshots` branch and prints
# one `CI-SCREENSHOT: <url>` line per image. ChatGPT, which fixes pull requests without a browser,
# cannot download workflow artifacts, but it can open these public links; the task manager app
# passes the lines on in its CI fix step.
#
# Usage: publish-failure-screenshots.sh <name>   (name: the workflow, e.g. full-game-e2e)
# Needs: GITHUB_TOKEN with contents: write, GITHUB_REPOSITORY, HEAD_SHA (the pull request's head).
set -euo pipefail

name="${1:?workflow name}"
branch="ci-screenshots"
max_images=8
keep_days=7

images=()
while IFS= read -r image; do images+=("$image"); done \
  < <(find test-results -name 'test-failed-*.png' 2>/dev/null | sort | head -n "$max_images")
if [ "${#images[@]}" -eq 0 ]; then
  echo "No failure screenshots to publish."
  exit 0
fi

sha="${HEAD_SHA:-$GITHUB_SHA}"
day="$(date -u +%F)"
dir="failures/$day/${sha:0:7}-$name"
remote="${REMOTE_URL:-https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git}"
work="$(mktemp -d)"

git -C "$work" init -q
git -C "$work" config user.name "github-actions[bot]"
git -C "$work" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
if git -C "$work" fetch -q --depth 1 "$remote" "$branch" 2>/dev/null; then
  git -C "$work" checkout -q -B "$branch" FETCH_HEAD
else
  git -C "$work" checkout -q --orphan "$branch"
  printf '# CI failure screenshots\n\nScreenshots of failed Playwright tests, kept for %s days. Written by CI.\n' "$keep_days" > "$work/README.md"
fi

mkdir -p "$work/$dir"
urls=()
for image in "${images[@]}"; do
  # test-results/<test file and title>-chromium/test-failed-1.png -> <test file and title>.png
  test_dir="$(basename "$(dirname "$image")")"
  file="$(printf '%s' "${test_dir%-chromium}" | tr -c 'A-Za-z0-9._-' '-' | cut -c1-100)-$(basename "$image")"
  cp "$image" "$work/$dir/$file"
  urls+=("https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${branch}/$dir/$file")
done

# Old days go, so the branch stays small.
cutoff="$(date -u -d "-$keep_days days" +%F 2>/dev/null || date -u -v-"$keep_days"d +%F)"
for old in "$work"/failures/*/; do
  [ -d "$old" ] || continue
  [ "$(basename "$old")" \< "$cutoff" ] && git -C "$work" rm -q -r "failures/$(basename "$old")"
done

git -C "$work" add -A
git -C "$work" commit -q -m "ci: failure screenshots of ${sha:0:7} ($name)"
# The other e2e jobs may push at the same time.
for attempt in 1 2 3 4 5 6; do
  if git -C "$work" push -q "$remote" "HEAD:$branch"; then
    for url in "${urls[@]}"; do echo "CI-SCREENSHOT: $url"; done
    exit 0
  fi
  git -C "$work" fetch -q --depth 1 "$remote" "$branch"
  git -C "$work" rebase -q FETCH_HEAD
done
echo "Could not publish failure screenshots."
