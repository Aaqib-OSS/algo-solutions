#!/usr/bin/env python3
"""Pure validation rules for beginner-friendly PR feedback and issue checks."""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Callable

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from create_in_progress_issues import (  # noqa: E402
    EXPLICIT_SOLVED_STATUS,
    IN_PROGRESS_PATTERN,
    SOLUTION_FILENAME,
)
from scripts.difficulty import normalize_difficulty  # noqa: E402
from scripts.solution_files import (  # noqa: E402
    PLACEHOLDER_AUTHOR,
    RETIRED_DIR,
    is_in_community_dir,
    parse_community_path,
)

FEEDBACK_MARKER = "<!-- pr-smart-feedback -->"
DIFFICULTY_RECURRING_TITLE = "Add missing Difficulty headers to remaining solution files"

DIFFICULTY_LINE_RE = re.compile(
    r"^\s*(?:#|//|--|/\*+|\*|<!--|;|%|\{-)\s*Difficulty\s*:\s*(.*?)\s*(?:\*/|-->|-\})?\s*$",
    re.IGNORECASE,
)
ISSUE_REF_RE = re.compile(r"(?<![\w/#&])#(\d+)\b")
FILENAME_IN_TEXT_RE = re.compile(r"\b(practice\d+\.[A-Za-z0-9]+)\b", re.IGNORECASE)
GENERATED_FILES = {"docs/data.json", "docs/code.json", "TOPICS.md"}

LANGUAGE_LABELS = {
    "c", "cpp", "csharp", "dart", "elixir", "go", "haskell", "java", "javascript", "julia", "kotlin",
    "lua", "php", "python", "r", "ruby", "rust", "scala", "swift", "typescript", "zig",
}


def labels_for_files(pr_files: list[dict]) -> list[str]:
    """Choose labels from the changed paths. Only labels that already exist in the repo."""
    labels: set[str] = set()
    for item in pr_files:
        path = item.get("filename") or ""
        parts = path.lower().split("/")
        if parts[0] in ("solutions", "tests") and len(parts) > 2:
            labels.add("algorithm" if parts[0] == "solutions" else "testing")
            if parts[1] in LANGUAGE_LABELS:
                labels.add(parts[1])
        elif parts[0] == ".github" and len(parts) > 2 and parts[1] in ("workflows", "scripts", "tests"):
            labels.add("github-actions")
        elif parts[0] == "scripts":
            labels.add("automation")
        elif path.lower().endswith(".md"):
            labels.add("documentation")
        elif parts[0] == "docs" and path not in GENERATED_FILES:
            labels.add("website")
    return sorted(labels)


def _safe_inline(text: str) -> str:
    """Neutralize backticks and line breaks for safe inline markdown rendering."""
    return re.sub(r"[\r\n`]+", " ", text).strip()


def extract_issue_numbers(text: str, limit: int = 10) -> list[int]:
    """Return unique referenced issue numbers in order, ignoring URL fragments."""
    cleaned = re.sub(r"https?://\S+", " ", text or "")
    seen: set[int] = set()
    numbers: list[int] = []
    for match in ISSUE_REF_RE.finditer(cleaned):
        num = int(match.group(1))
        if num > 0 and num not in seen:
            seen.add(num)
            numbers.append(num)
            if len(numbers) >= limit:
                break
    return numbers


def classify_issue(issue: dict) -> str | None:
    """Map an issue dict to a check category, or None if no automated check applies."""
    title = (issue.get("title") or "").strip()
    lowered = title.lower()
    if title == DIFFICULTY_RECURRING_TITLE:
        return "difficulty_recurring"
    if "difficulty" in lowered and ("add" in lowered or "missing" in lowered or "rank" in lowered):
        return "difficulty_single"
    if "fix and complete" in lowered or "in progress" in lowered or "in-progress" in lowered:
        return "in_progress"
    if "missing test" in lowered or "[test]:" in lowered or lowered.startswith("add test for"):
        return "missing_test"
    if "failing test" in lowered or "fix failing" in lowered or "[fix]:" in lowered:
        return "failing_test"
    return None


def extract_filename_hint(issue: dict) -> str | None:
    """Extract the first practice<n>.<ext> filename from the issue title or body."""
    for source in (issue.get("title") or "", issue.get("body") or ""):
        match = FILENAME_IN_TEXT_RE.search(source)
        if match:
            return match.group(1).lower()
    return None


def check_difficulty_text(content: str) -> tuple[bool, str]:
    """Return (is_valid, detail_message) for the Difficulty header in the first 30 lines."""
    for line in (content or "").splitlines()[:30]:
        match = DIFFICULTY_LINE_RE.match(line)
        if match:
            raw = match.group(1).strip()
            if not raw:
                return False, "blank"
            tier, _ = normalize_difficulty(raw)
            if tier != "Unspecified":
                return True, raw
            return False, f"unrecognized:{_safe_inline(raw)}"
    return False, "missing"


def has_in_progress_marker(content: str) -> bool:
    """Return True if the file header still marks the solution as unfinished."""
    for line in (content or "").splitlines()[:30]:
        if IN_PROGRESS_PATTERN.search(line):
            return True
        if EXPLICIT_SOLVED_STATUS.search(line):
            return False
    return False


def _matching_solution_files(pr_files: list[dict], filename: str) -> list[dict]:
    target = filename.lower()
    return [
        f for f in pr_files
        if f.get("status") != "removed"
        and (f.get("filename") or "").startswith("solutions/")
        and Path(f.get("filename") or "").name.lower() == target
    ]


def check_referenced_issues(
    pr_files: list[dict],
    referenced_issues: list[dict],
    get_file_content: Callable[[str], str | None],
    repo: str,
) -> list[str]:
    """Check referenced issues against PR changes and return plain-English follow-up notes."""
    notes: list[str] = []
    changed_paths = {
        (f.get("filename") or "").lower()
        for f in pr_files
        if f.get("status") != "removed"
    }
    diff_guide = f"https://github.com/{repo}/blob/main/docs/DIFFICULTY_RANKING.md"
    contrib_guide = f"https://github.com/{repo}/blob/main/CONTRIBUTING.md"

    for issue in referenced_issues:
        kind = classify_issue(issue)
        if not kind:
            continue
        num = issue.get("number")
        filename_hint = extract_filename_hint(issue)

        if kind == "difficulty_recurring":
            main_sol_files = [
                f for f in pr_files
                if f.get("status") != "removed"
                and (f.get("filename") or "").startswith("solutions/")
                and not is_in_community_dir(f.get("filename") or "")
                and SOLUTION_FILENAME.fullmatch(Path(f.get("filename") or "").name)
            ]
            if not main_sol_files:
                notes.append(
                    f"**Issue #{num} (Difficulty headers):** You mentioned this issue, but no solution file was changed in this PR. "
                    f"Pick a file from #{num} and add a `Difficulty:` line below `Source:`. "
                    f"See [Difficulty guide]({diff_guide})."
                )
                continue
            still_missing: list[str] = []
            for f in main_sol_files:
                path = f["filename"]
                content = get_file_content(path)
                if content is None:
                    continue
                ok, reason = check_difficulty_text(content)
                if not ok:
                    detail = f"unknown value `{reason.split(':', 1)[1]}`" if reason.startswith("unrecognized:") else reason
                    still_missing.append(f"`{path}` ({detail})")
            if still_missing:
                joined = ", ".join(still_missing[:5])
                notes.append(
                    f"**Issue #{num} (Difficulty headers):** Still needs a valid `Difficulty:` line in: {joined}. "
                    f"Example: `# Difficulty: Easy` (or `// Difficulty: 7 kyu`). "
                    f"Check [Difficulty guide]({diff_guide}) for valid words."
                )

        elif kind == "difficulty_single" and filename_hint:
            matches = _matching_solution_files(pr_files, filename_hint)
            if not matches:
                notes.append(
                    f"**Issue #{num} (`{filename_hint}`):** You mentioned this issue, but `{filename_hint}` is not changed in this PR yet. "
                    f"Edit that file and add `Difficulty:` right below `Source:` (see [Difficulty guide]({diff_guide}))."
                )
                continue
            for f in matches:
                content = get_file_content(f["filename"])
                if content is None:
                    continue
                ok, reason = check_difficulty_text(content)
                if not ok:
                    problem_txt = (
                        f"the value `{reason.split(':', 1)[1]}` is not recognized"
                        if reason.startswith("unrecognized:")
                        else f"the `Difficulty:` line is {reason}"
                    )
                    notes.append(
                        f"**Issue #{num} (`{f['filename']}`):** Not finished yet because {problem_txt}. "
                        f"Add a valid rank from the problem website (example: `Difficulty: Easy` or `Difficulty: 7 kyu`). "
                        f"See [Difficulty guide]({diff_guide})."
                    )

        elif kind == "in_progress" and filename_hint:
            matches = _matching_solution_files(pr_files, filename_hint)
            if not matches:
                notes.append(
                    f"**Issue #{num} (`{filename_hint}`):** You mentioned this issue, but `{filename_hint}` is not changed in this PR yet."
                )
                continue
            for f in matches:
                content = get_file_content(f["filename"])
                if content is not None and has_in_progress_marker(content):
                    notes.append(
                        f"**Issue #{num} (`{f['filename']}`):** The top of this file still says `IN PROGRESS` (or `WIP`/`TODO`). "
                        f"When your fix is ready, change that line to `Status: Done`."
                    )

        elif kind == "missing_test" and filename_hint:
            stem = Path(filename_hint).stem
            ext = Path(filename_hint).suffix
            expected_name = f"test_{stem}{ext}".lower()
            has_test = any(
                p.startswith("tests/") and Path(p).name.lower() == expected_name
                for p in changed_paths
            )
            if not has_test:
                notes.append(
                    f"**Issue #{num} (missing test):** No `{expected_name}` file was added in this PR yet. "
                    f"Put it in `tests/<language>/{expected_name}`. "
                    f"See [how to add a test]({contrib_guide}#3-adding-a-test-file-required-for-new-solutions)."
                )

        elif kind == "failing_test" and filename_hint:
            stem = Path(filename_hint).stem
            ext = Path(filename_hint).suffix
            sol_name = filename_hint.lower()
            test_name = f"test_{stem}{ext}".lower()
            touched_pair = any(
                Path(p).name.lower() in (sol_name, test_name)
                for p in changed_paths
            )
            if not touched_pair:
                notes.append(
                    f"**Issue #{num} (failing test):** Neither `{sol_name}` nor `{test_name}` was changed in this PR yet."
                )

    return notes


def check_pr_edge_cases(
    pr: dict,
    pr_files: list[dict],
    file_exists_on_base: Callable[[str], bool],
    author_has_write_access: bool,
    repo: str,
) -> tuple[list[str], list[dict[str, str]]]:
    """Return (feedback_notes, missing_test_requests) for common beginner PR mistakes."""
    notes: list[str] = []
    missing_tests: list[dict[str, str]] = []
    author = (pr.get("user") or {}).get("login", "")
    contrib_guide = f"https://github.com/{repo}/blob/main/CONTRIBUTING.md"
    start_guide = f"https://github.com/{repo}/blob/main/docs/GETTING_STARTED.md"
    faq_guide = f"https://github.com/{repo}/blob/main/docs/support-faq-troubleshooting.md"

    active_files = [f for f in pr_files if f.get("status") != "removed"]
    active_paths = {f.get("filename") or "" for f in active_files}
    lower_active_paths = {p.lower() for p in active_paths}

    edited_generated = sorted(p for p in active_paths if p in GENERATED_FILES)
    if edited_generated:
        files_md = ", ".join(f"`{p}`" for p in edited_generated)
        notes.append(
            f"**Generated file changed:** {files_md} updates automatically after merge, so you usually do not need to edit it. "
            f"See [FAQ]({faq_guide})."
        )

    uppercase_lang_dirs: list[str] = []
    solution_stems: set[str] = set()
    missing_new_sol_tests: list[str] = []

    for f in active_files:
        rel = f.get("filename") or ""
        parts = rel.split("/")
        if len(parts) >= 2 and parts[0] in ("solutions", "tests") and parts[1] != parts[1].lower():
            uppercase_lang_dirs.append(f"`{rel}` (use `{parts[0]}/{parts[1].lower()}/...`)")

        if not rel.startswith("solutions/"):
            continue

        if len(parts) >= 3 and parts[2] == RETIRED_DIR:
            notes.append(
                f"**Old folder used:** `{rel}` uses `improvements/`, which moved to `community/`. "
                f"Move it to `solutions/<language>/community/practice<n>/{author}.<ext>` "
                f"([guide]({contrib_guide}#2-add-your-own-solution-to-an-existing-problem))."
            )
            continue

        if is_in_community_dir(rel):
            parsed = parse_community_path(rel)
            if parsed is None:
                notes.append(
                    f"**Community file path:** `{rel}` should look like "
                    f"`solutions/<language>/community/practice<n>/{author}.<ext>` "
                    f"([guide]({contrib_guide}#2-add-your-own-solution-to-an-existing-problem))."
                )
                continue
            solution_stems.add(f"{parsed.language}/{parsed.stem}")
            if parsed.author.lower() == PLACEHOLDER_AUTHOR:
                notes.append(
                    f"**Rename your file:** Replace `your-github-username` in `{rel}` with your real GitHub username (`{author}`)."
                )
            elif (
                not author_has_write_access
                and author
                and parsed.author.lower() != author.lower()
            ):
                notes.append(
                    f"**Check filename:** `{rel}` uses `{parsed.author}`, not your username (`{author}`). "
                    f"Please do not edit another person's solution file."
                )

            if not file_exists_on_base(parsed.solution_path) and parsed.solution_path.lower() not in lower_active_paths:
                notes.append(
                    f"**Main solution not found:** `{parsed.solution_path}` does not exist yet. "
                    f"Check the problem number, or add it as a new solution ([guide]({contrib_guide}#1-how-to-name-and-place-a-solution-file))."
                )
            elif (
                parsed.test_path.lower() not in lower_active_paths
                and not file_exists_on_base(parsed.test_path)
            ):
                missing_tests.append({
                    "language": parsed.language,
                    "stem": parsed.stem,
                    "ext": parsed.ext,
                    "solution_path": parsed.solution_path,
                    "test_path": parsed.test_path,
                })
        elif SOLUTION_FILENAME.fullmatch(Path(rel).name) and len(parts) == 3:
            lang, fname = parts[1], parts[2]
            stem = Path(fname).stem
            ext = Path(fname).suffix
            solution_stems.add(f"{lang}/{stem}")
            if f.get("status") == "added":
                expected_test = f"tests/{lang}/test_{stem}{ext}"
                if expected_test.lower() not in lower_active_paths and not file_exists_on_base(expected_test):
                    missing_new_sol_tests.append(f"`{expected_test}` (for `{rel}`)")

    if uppercase_lang_dirs:
        notes.append(
            f"**Folder name must be lowercase:** Fix {', '.join(uppercase_lang_dirs[:3])}."
        )

    if missing_new_sol_tests:
        notes.append(
            f"**Missing test for new solution:** Please add {', '.join(missing_new_sol_tests[:3])} with at least one check (`assert`). "
            f"See [test examples]({contrib_guide}#3-adding-a-test-file-required-for-new-solutions)."
        )

    if len(solution_stems) >= 2:
        notes.append(
            f"**Tip (many solutions in one PR):** This PR touches {len(solution_stems)} different solutions. "
            f"Smaller PRs (1 solution per PR) are faster to review and merge."
        )

    if pr.get("mergeable") is False or pr.get("mergeable_state") == "dirty":
        notes.append(
            f"**Merge conflict:** Your branch is out of date with `main`. "
            f"Update your branch and fix the conflicting lines (see [Getting Started]({start_guide}))."
        )

    if not (pr.get("body") or "").strip():
        notes.append(
            "**Empty description (optional tip):** Add 1 short sentence about what you changed, "
            "and write `Closes #<number>` if this solves an issue."
        )

    return notes, missing_tests


def build_feedback_comment(
    author: str,
    items: list[str],
    repo: str,
    all_fixed: bool = False,
) -> str:
    """Format the single updating PR feedback comment in simple, clear English."""
    if all_fixed:
        return "\n".join([
            FEEDBACK_MARKER,
            f"Hi @{author}, good news! Everything checked by the bot looks complete now.",
            "",
            "Next step: wait for a maintainer to approve your pull request. After that, it merges by itself.",
        ])

    lines = [
        FEEDBACK_MARKER,
        f"Hi @{author}, thanks for your pull request! Here are a few quick things to check:",
        "",
    ]
    for item in items:
        lines.append(f"- {item}")
    lines.extend([
        "",
        "Push any fixes to this **same branch** and this message updates automatically (no need to close and reopen the PR).",
        f"Need help? Ask here anytime, or check [CONTRIBUTING.md](https://github.com/{repo}/blob/main/CONTRIBUTING.md) and [FAQ](https://github.com/{repo}/blob/main/docs/support-faq-troubleshooting.md).",
    ])
    return "\n".join(lines)

