"""Tests for the workflow files and the Python pull request rules."""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

GITHUB = Path(__file__).resolve().parents[1]
ROOT = GITHUB.parent
sys.path.insert(0, str(GITHUB / "scripts"))

from pr_feedback_rules import labels_for_files  # noqa: E402


def load(path):
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    data["on"] = data.pop(True, data.get("on"))  # YAML reads the key "on" as true
    return data


WORKFLOWS = {p.name: load(p) for p in sorted((GITHUB / "workflows").glob("*.yml"))}
MERGE_JS = (GITHUB / "scripts" / "auto_merge.js").read_text(encoding="utf-8")


def steps():
    for name, flow in WORKFLOWS.items():
        for job in flow["jobs"].values():
            for step in job["steps"]:
                yield name, flow, step


class WorkflowTest(unittest.TestCase):
    def test_every_job_has_a_timeout_and_permissions(self):
        for name, flow in WORKFLOWS.items():
            self.assertIn("permissions", flow, name)
            for job in flow["jobs"].values():
                self.assertIn("timeout-minutes", job, name)

    def test_queue_max_is_not_mixed_with_cancel(self):
        for name, flow in WORKFLOWS.items():
            for holder in (flow, *flow["jobs"].values()):
                group = holder.get("concurrency") or {}
                if group.get("queue") == "max":
                    self.assertNotEqual(group.get("cancel-in-progress"), True, name)

    def test_privileged_workflows_only_check_out_main(self):
        for name, flow, step in steps():
            if not {"pull_request_target", "workflow_run", "issue_comment"} & set(flow["on"]):
                continue
            if str(step.get("uses", "")).startswith("actions/checkout"):
                self.assertIn((step.get("with") or {}).get("ref"),
                              ("main", "${{ github.event.repository.default_branch || 'main' }}"), name)

    def test_no_untrusted_text_inside_scripts(self):
        bad = re.compile(r"\$\{\{[^}]*(?:title|body|head\.ref|head_ref|\.login)[^}]*\}\}")
        for name, _, step in steps():
            code = step.get("run", "") + (step.get("with") or {}).get("script", "")
            self.assertIsNone(bad.search(code), name)

    def test_workflow_names_used_elsewhere_exist(self):
        names = {flow["name"] for flow in WORKFLOWS.values()}
        self.assertLessEqual(set(WORKFLOWS["coauthor-merge.yml"]["on"]["workflow_run"]["workflows"]), names)
        advisory = re.search(r"ADVISORY_WORKFLOWS = new Set\(\[(.*?)\]\)", MERGE_JS, re.S).group(1)
        self.assertLessEqual(set(re.findall(r'"([^"]+)"', advisory)), names)
        for check in re.findall(r'\{ name: "([^"]+)", applies', MERGE_JS):
            flow = next((f for f in WORKFLOWS.values() if f["name"] == check), None)
            self.assertIsNotNone(flow, check)
            self.assertIn(check, [job.get("name") for job in flow["jobs"].values()])

    def test_dispatched_workflows_accept_the_dispatch(self):
        for target in set(re.findall(r'workflow_id: "([^"]+)"', MERGE_JS)):
            self.assertIn("workflow_dispatch", WORKFLOWS[target]["on"], target)
            for job in WORKFLOWS[target]["jobs"].values():
                condition = str(job.get("if", ""))
                # The merge bot starts these, so a plain "not the bot" rule would skip them.
                if "github.actor" in condition:
                    self.assertRegex(condition, r"event_name (!= 'push'|== 'workflow_dispatch') \|\|", target)

    def test_inline_javascript_parses(self):
        code = []
        for name, _, step in steps():
            script = (step.get("with") or {}).get("script")
            if script:
                code.append(f"new (Object.getPrototypeOf(async function(){{}}).constructor)({script!r});")
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "check.js"
            file.write_text("\n".join(code), encoding="utf-8")
            result = subprocess.run(["node", str(file)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


class LabelTest(unittest.TestCase):
    def test_labels(self):
        cases = {
            "solutions/python/practice1.py": ["algorithm", "python"],
            "tests/go/test_practice1.go": ["go", "testing"],
            "solutions/newlang/practice1.xx": ["algorithm"],
            "docs/GETTING_STARTED.md": ["documentation"],
            "docs/js/app.js": ["website"],
            "docs/data.json": [],
            ".github/workflows/x.yml": ["github-actions"],
            "LICENSE": [],
        }
        for path, expected in cases.items():
            self.assertEqual(labels_for_files([{"filename": path}]), expected, path)


@unittest.skipIf(os.name == "nt" and not os.environ.get("TEST_BASH"), "needs a POSIX bash")
class CommitGeneratedTest(unittest.TestCase):
    """Runs the push script against a temporary local repository."""

    def setUp(self):
        self.bash = os.environ.get("TEST_BASH", "bash")
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.git("init", "-q", "--bare", "-b", "main", "origin.git", cwd=self.tmp)
        self.a = self.clone("a")
        shutil.copy(GITHUB / "scripts" / "commit_generated.sh", self.a / "push.sh")
        (self.a / "source.txt").write_text("one\n", newline="\n")
        self.save(self.a, "first")

    def git(self, *args, cwd):
        return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()

    def clone(self, name):
        self.git("clone", "-q", "origin.git", name, cwd=self.tmp)
        for key, value in (("user.name", "t"), ("user.email", "t@example.com"), ("core.autocrlf", "false")):
            self.git("config", key, value, cwd=self.tmp / name)
        return self.tmp / name

    def save(self, repo, message):
        self.git("add", "-A", cwd=repo)
        self.git("commit", "-qm", message, cwd=repo)
        self.git("push", "-q", "origin", "HEAD:main", cwd=repo)

    def push(self, command="cp source.txt out.txt"):
        env = {**os.environ, "RETRY_SECONDS": "0", "GITHUB_STEP_SUMMARY": ""}
        return subprocess.run([self.bash, "push.sh", "chore: out", command, "out.txt"],
                              cwd=self.a, env=env, capture_output=True, text=True)

    def on_main(self, file):
        return self.git("show", f"main:{file}", cwd=self.tmp / "origin.git")

    def test_commits_once_and_then_has_nothing_to_do(self):
        self.assertEqual(self.push().returncode, 0)
        self.assertEqual(self.on_main("out.txt"), "one")
        self.assertIn("Already up to date", self.push().stdout)

    def test_regenerates_when_main_moves_during_the_run(self):
        b = self.clone("b")
        (b / "source.txt").write_text("two\n", newline="\n")
        (b / "out.txt").write_text("conflicting\n", newline="\n")
        self.git("add", "-A", cwd=b)
        self.git("commit", "-qm", "race", cwd=b)
        # The first time, the command lets the other clone push before this one.
        result = self.push("cp source.txt out.txt; git -C ../b push -q origin HEAD:main 2>/dev/null || true")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Pushed on attempt 2", result.stdout)
        self.assertEqual(self.on_main("out.txt"), "two")

    def test_a_failing_command_fails_the_job(self):
        self.assertNotEqual(self.push("exit 3").returncode, 0)


if __name__ == "__main__":
    unittest.main()
