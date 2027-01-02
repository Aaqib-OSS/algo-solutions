# How the automation works

This page is for the maintainer. Contributors do not need to read it.

## Your only job: approve

Open a pull request, go to **Files changed**, then **Review changes** > **Approve**.
The label `ready-to-approve` shows which pull requests are waiting for you.

After you approve:

1. If GitHub holds the checks of a new contributor, the bot starts them.
2. The bot waits until all checks are green.
3. It squash-merges the pull request and adds you as co-author.
4. It thanks the contributor and updates the index, `TOPICS.md` and the contributors list.

| Situation | What happens |
|---|---|
| A check is red | No merge. The contributor gets a note. |
| New commits after your approval | No merge. You must approve the new code too. |
| Merge conflict | No merge. The contributor gets the steps to fix it. |
| You clicked **Request changes** | No merge until you approve. |
| Draft pull request | No merge until it is ready for review. |
| A check was cancelled by GitHub | The bot runs it again (up to 3 times). |
| You approve many at once | They merge one by one. |
| An event was missed | A check every 30 minutes finds it. |

GitHub does not let you approve your **own** pull request. Comment `/merge` on it instead.
`/merge --force` skips the checks.

## Show merges under your name (optional)

Without this step, GitHub shows that `github-actions` merged the pull request.

1. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for this repository only.
2. Give it **Contents: Read and write**, **Pull requests: Read and write** and **Workflows: Read and write**.
3. Add it under **Settings > Secrets and variables > Actions** with the name `MERGE_TOKEN`.

If the token expires, merges continue as `github-actions`.

Without this token, the bot cannot merge pull requests that change files in `.github/workflows/`. Merge those yourself.

## Let another person approve (optional)

Only the repository owner counts by default. To change this, add the variable `AUTO_MERGE_APPROVERS`
with GitHub usernames, for example `Huerte, octocat`.

## Workflows

| File | Job |
|---|---|
| `coauthor-merge.yml` | Merges approved pull requests and sets the `ready-to-approve` and `needs-work` labels |
| `pr-approved.yml` | Tells the merge workflow that you approved |
| `pr-welcome-feedback.yml` | Welcomes a new contributor, once |
| `pr-smart-feedback.yml` | Adds labels and explains common mistakes |
| `pr-merged-thanks.yml` | Thanks for the first merged pull request |
| `pr-thanks-returning.yml` | Thanks for every merged pull request after the first |
| `community-care.yml` | `/claim`, `/unclaim`, one reminder after 7 quiet days, frees claims after 14 quiet days |
| `validate-solution-*.yml` | Checks headers, copies and tests |
| `auto-*.yml` | Opens issues for unfinished work and brings back recurring issues |
| `update-*.yml` | Updates the generated files |
| `check-automation.yml` | Tests all of the above |
