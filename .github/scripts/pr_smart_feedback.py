#!/usr/bin/env python3
"""Inspect a pull request via the GitHub API and post friendly, plain-English feedback."""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
from pathlib import Path

import requests

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from pr_feedback_rules import (  # noqa: E402
    FEEDBACK_MARKER,
    build_feedback_comment,
    check_pr_edge_cases,
    check_referenced_issues,
    extract_issue_numbers,
    labels_for_files,
)


MAX_ISSUES_PER_PR = 3


class GitHubClient:
    """Minimal authenticated GitHub REST client (never executes PR code)."""

    def __init__(self, repo: str, token: str) -> None:
        self.repo = repo
        self.base = f"https://api.github.com/repos/{repo}"
        self.session = requests.Session()
        self.session.headers.update({
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2022-11-28",
        })

    def get(self, path: str, params: dict | None = None) -> requests.Response:
        return self.session.get(f"{self.base}{path}", params=params, timeout=20)

    def post(self, path: str, payload: dict) -> requests.Response:
        return self.session.post(f"{self.base}{path}", json=payload, timeout=20)

    def patch(self, path: str, payload: dict) -> requests.Response:
        return self.session.patch(f"{self.base}{path}", json=payload, timeout=20)

    def get_pr(self, pr_number: int) -> dict:
        resp = self.get(f"/pulls/{pr_number}")
        resp.raise_for_status()
        return resp.json()

    def list_pr_files(self, pr_number: int) -> list[dict]:
        files: list[dict] = []
        for page in range(1, 31):  # GitHub lists at most 3000 files
            resp = self.get(f"/pulls/{pr_number}/files", params={"per_page": 100, "page": page})
            resp.raise_for_status()
            batch = resp.json()
            if not isinstance(batch, list):
                break
            files.extend(batch)
            if len(batch) < 100:
                break
        return files

    def add_labels(self, pr_number: int, labels: list[str]) -> None:
        resp = self.post(f"/issues/{pr_number}/labels", {"labels": labels})
        if resp.status_code != 200:
            print(f"Warning: could not add labels ({resp.status_code}): {resp.text}", file=sys.stderr)

    def get_issue(self, number: int) -> dict | None:
        try:
            resp = self.get(f"/issues/{number}")
            if resp.status_code != 200:
                return None
            data = resp.json()
            return None if data.get("pull_request") else data
        except requests.RequestException as exc:
            print(f"Warning: could not fetch issue #{number}: {exc}", file=sys.stderr)
            return None

    def get_file_content(self, path: str, ref: str, repo_override: str | None = None) -> str | None:
        try:
            url = (
                f"https://api.github.com/repos/{repo_override}/contents/{path}"
                if repo_override
                else f"{self.base}/contents/{path}"
            )
            resp = self.session.get(url, params={"ref": ref}, timeout=20)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if data.get("encoding") == "base64" and data.get("content"):
                return base64.b64decode(data["content"]).decode("utf-8-sig", errors="replace")
            return None
        except (requests.RequestException, ValueError) as exc:
            print(f"Warning: could not read {path} at {ref}: {exc}", file=sys.stderr)
            return None

    def file_exists(self, path: str, ref: str) -> bool:
        try:
            resp = self.get(f"/contents/{path}", params={"ref": ref})
            return resp.status_code == 200
        except requests.RequestException:
            return False

    def has_write_access(self, username: str) -> bool:
        if not username:
            return False
        try:
            resp = self.get(f"/collaborators/{username}/permission")
            if resp.status_code != 200:
                return False
            return resp.json().get("permission") in ("admin", "maintain", "write")
        except requests.RequestException:
            return False

    def list_open_issues(self) -> list[dict]:
        issues: list[dict] = []
        for page in range(1, 6):
            try:
                resp = self.get(
                    "/issues",
                    params={"state": "open", "per_page": 100, "page": page},
                )
                if resp.status_code != 200:
                    break
                batch = resp.json()
                if not isinstance(batch, list) or not batch:
                    break
                issues.extend(item for item in batch if not item.get("pull_request"))
                if len(batch) < 100:
                    break
            except requests.RequestException:
                break
        return issues

    def create_missing_test_issue(self, req: dict[str, str], open_issues: list[dict]) -> int | None:
        sol_path = req["solution_path"]
        test_path = req["test_path"]
        sol_name = Path(sol_path).name
        test_name = Path(test_path).name
        sol_pat = re.compile(rf"(?<![A-Za-z0-9_]){re.escape(sol_name)}(?![A-Za-z0-9_.])", re.IGNORECASE)
        test_pat = re.compile(rf"(?<![A-Za-z0-9_]){re.escape(test_name)}(?![A-Za-z0-9_.])", re.IGNORECASE)

        for issue in open_issues:
            text = f"{issue.get('title', '')}\n{issue.get('body', '')}"
            lowered = text.lower()
            is_missing_test = any(m in lowered for m in ("missing test", "add test", "add a test", "no test"))
            if is_missing_test and (sol_pat.search(text) or test_pat.search(text)):
                return issue.get("number")

        title = f"Add missing test for {req['stem']} ({sol_name})"
        body = "\n".join([
            f"## Add a test for `{sol_path}`",
            "",
            f"A contributor shared their own solution for `{sol_path}`, but this problem does not have a test file yet.",
            "",
            f"**Solution file:** [`{sol_name}`](https://github.com/{self.repo}/blob/main/{sol_path})",
            f"**New test file to create:** `{test_path}`",
            f"**Language:** {req['language']}",
            "",
            "### Steps",
            f"1. Read `{sol_path}` to see the function or class name and what it should return.",
            f"2. Create `{test_path}` with simple checks (`assert`) for normal and edge cases.",
            "3. Test it on your computer to make sure it passes.",
            "4. Open a pull request and mention this issue (`Closes #<issue-number>`).",
            "",
            f"Need help? See [CONTRIBUTING.md](https://github.com/{self.repo}/blob/main/CONTRIBUTING.md#3-adding-a-test-file-required-for-new-solutions) and [Getting Started Guide](https://github.com/{self.repo}/blob/main/docs/GETTING_STARTED.md).",
        ])
        resp = self.post("/issues", {
            "title": title,
            "body": body,
            "labels": ["enhancement", "help wanted", "good first issue", "beginner-friendly"],
        })
        if resp.status_code in (200, 201):
            created = resp.json()
            open_issues.append(created)
            return created.get("number")
        print(f"Warning: failed to create missing-test issue ({resp.status_code}): {resp.text}", file=sys.stderr)
        return None

    def find_bot_comment(self, pr_number: int) -> dict | None:
        for page in range(1, 6):
            resp = self.get(f"/issues/{pr_number}/comments", params={"per_page": 100, "page": page})
            if resp.status_code != 200:
                return None
            batch = resp.json()
            if not isinstance(batch, list) or not batch:
                return None
            for comment in batch:
                is_bot = (comment.get("user") or {}).get("type") == "Bot"
                if is_bot and FEEDBACK_MARKER in (comment.get("body") or ""):
                    return comment
            if len(batch) < 100:
                return None
        return None

    def upsert_comment(self, pr_number: int, existing: dict | None, body: str) -> None:
        if existing:
            if (existing.get("body") or "").strip() == body.strip():
                print("Feedback comment is already up to date.")
                return
            resp = self.patch(f"/issues/comments/{existing['id']}", {"body": body})
            resp.raise_for_status()
            print(f"Updated feedback comment #{existing['id']} on PR #{pr_number}.")
        else:
            resp = self.post(f"/issues/{pr_number}/comments", {"body": body})
            resp.raise_for_status()
            print(f"Posted feedback comment on PR #{pr_number}.")


def write_summary(text: str) -> None:
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY", "").strip()
    if not summary_path:
        return
    with open(summary_path, "a", encoding="utf-8") as fh:
        fh.write(f"### Smart PR Feedback\n\n{text}\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Post plain-English PR checks and issue follow-ups.")
    parser.add_argument("--pr-number", type=int, default=0, help="PR number override")
    parser.add_argument("--dry-run", action="store_true", help="Print comment without posting")
    args = parser.parse_args()

    repo = os.environ.get("GITHUB_REPOSITORY", "").strip()
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not repo or not token:
        print("ERROR: GITHUB_REPOSITORY and GITHUB_TOKEN must be set.", file=sys.stderr)
        return 1

    pr_number = args.pr_number
    if not pr_number:
        event_path = os.environ.get("GITHUB_EVENT_PATH", "").strip()
        if event_path and Path(event_path).is_file():
            event = json.loads(Path(event_path).read_text(encoding="utf-8"))
            pr_number = (event.get("pull_request") or {}).get("number") or 0

    if pr_number <= 0:
        print("No valid pull request number found. Skipping.")
        return 0

    gh = GitHubClient(repo, token)
    pr = gh.get_pr(pr_number)
    user = pr.get("user") or {}
    author = user.get("login", "")
    if not author or user.get("type") == "Bot" or re.search(r"\[bot\]|(-bot$)|(^bot-)", author, re.I):
        print(f"PR #{pr_number} author '{author}' is a bot. Skipping.")
        return 0

    pr_files = gh.list_pr_files(pr_number)
    current_labels = {label.get("name") for label in pr.get("labels") or []}
    new_labels = [name for name in labels_for_files(pr_files) if name not in current_labels]
    if new_labels:
        if args.dry_run:
            print(f"Would add labels: {', '.join(new_labels)}")
        else:
            gh.add_labels(pr_number, new_labels)

    base_ref = (pr.get("base") or {}).get("ref") or "main"
    head_info = pr.get("head") or {}
    head_sha = head_info.get("sha") or ""
    head_repo = (head_info.get("repo") or {}).get("full_name") or None
    content_cache: dict[str, str | None] = {}

    def get_file_content(path: str) -> str | None:
        if path not in content_cache:
            content = gh.get_file_content(path, head_sha)
            if content is None and head_repo and head_repo.lower() != repo.lower():
                content = gh.get_file_content(path, head_sha, repo_override=head_repo)
            content_cache[path] = content
        return content_cache[path]

    base_exists_cache: dict[str, bool] = {}

    def file_exists_on_base(path: str) -> bool:
        if path not in base_exists_cache:
            base_exists_cache[path] = gh.file_exists(path, base_ref)
        return base_exists_cache[path]

    issue_nums = extract_issue_numbers(f"{pr.get('title') or ''}\n{pr.get('body') or ''}")
    referenced_issues = [i for n in issue_nums if (i := gh.get_issue(n)) is not None]

    issue_notes = check_referenced_issues(pr_files, referenced_issues, get_file_content, repo)
    has_write = gh.has_write_access(author)
    edge_notes, missing_tests = check_pr_edge_cases(pr, pr_files, file_exists_on_base, has_write, repo)

    created_notes: list[str] = []
    if missing_tests:
        open_issues = [] if args.dry_run else gh.list_open_issues()
        # One pull request must not be able to fill the issue list.
        for req in missing_tests[:MAX_ISSUES_PER_PR]:
            if args.dry_run:
                created_notes.append(
                    f"**No test yet for `{req['solution_path']}`:** Your PR is not blocked. "
                    f"The bot would open an issue to add `{req['test_path']}`."
                )
            else:
                issue_num = gh.create_missing_test_issue(req, open_issues)
                ref = f"#{issue_num}" if issue_num else "a new issue"
                created_notes.append(
                    f"**No test yet for `{req['solution_path']}`:** Your PR is not blocked. "
                    f"We tracked the missing test (`{req['test_path']}`) in {ref}."
                )

    all_items = [*issue_notes, *created_notes, *edge_notes]
    existing_comment = None if args.dry_run else gh.find_bot_comment(pr_number)

    if not all_items:
        if existing_comment:
            body = build_feedback_comment(author, [], repo, all_fixed=True)
            if args.dry_run:
                print(body)
            else:
                gh.upsert_comment(pr_number, existing_comment, body)
            write_summary(f"PR #{pr_number}: all previous items are now complete.")
        else:
            print(f"PR #{pr_number} looks clean; no feedback comment needed.")
            write_summary(f"PR #{pr_number}: no issues found; skipped comment.")
        return 0

    body = build_feedback_comment(author, all_items, repo, all_fixed=False)
    if args.dry_run:
        print(body)
    else:
        gh.upsert_comment(pr_number, existing_comment, body)
    write_summary(f"PR #{pr_number}: posted {len(all_items)} plain-English hint(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
