#!/usr/bin/env bash
# Regenerate files, commit them, and push to main.
#
# Usage: commit_generated.sh "<commit message>" "<command>" <file>...
#
# When another commit lands on main first, the push is refused. This script then
# starts again from the newest main and regenerates the files. It never rebases
# generated files, so they cannot cause a merge conflict.
set -euo pipefail

main() {
  local message="$1" command="$2"
  shift 2
  local max=8 attempt

  git config user.name "github-actions[bot]"
  git config user.email "github-actions[bot]@users.noreply.github.com"

  for ((attempt = 1; attempt <= max; attempt++)); do
    if git fetch --quiet origin main; then
      git reset --quiet --hard origin/main
      bash -c "$command"
      git add -- "$@"
      if git diff --cached --quiet; then
        echo "Already up to date."
        summary "Already up to date. Nothing to commit."
        return 0
      fi
      git commit --quiet -m "$message"
      if git push --quiet origin HEAD:main; then
        echo "Pushed on attempt $attempt."
        summary "Updated and pushed: $*"
        return 0
      fi
    fi
    echo "Attempt $attempt of $max did not work. Trying again with the newest main."
    sleep "$((${RETRY_SECONDS:-3} * attempt + RANDOM % 4))"
  done

  echo "::error::Could not push after $max attempts."
  return 1
}

summary() {
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$1" >> "$GITHUB_STEP_SUMMARY"; fi
}

# The exit keeps bash from reading this file again after "git reset" replaced it.
main "$@"; exit $?
