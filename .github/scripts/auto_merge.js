"use strict";
// Squash-merges pull requests that the maintainer approved and whose checks pass.
// It reads pull request data through the API only. It never runs pull request code.

const { isBot, findMarkedComment, upsertComment } = require("./pr_lib.js");

const STATUS_MARKER = "<!-- auto-merge-status -->";
const BASE_BRANCH = "main";
const MAX_RUN_ATTEMPTS = 3;

const LABELS = {
  ready: { name: "ready-to-approve", color: "0e8a16", description: "Checks passed. Waiting for the maintainer to approve" },
  work: { name: "needs-work", color: "d93f0b", description: "The author needs to fix something first" },
};

// A check from these workflows never blocks a merge. Checks from any other
// workflow do, so a new test workflow protects main without editing this list.
const ADVISORY_WORKFLOWS = new Set([
  "Co-authored Merge",
  "PR Approved Signal",
  "Smart PR Feedback & Issue Check",
  "PR Welcome & Review Hint",
  "Celebrate Merged PR",
  "Thank Returning Contributor",
  "Update Contributors",
]);

// Checks that must exist (not only "not fail") when these files change.
// Keep this in step with the "paths" filters of the validate workflows.
const REQUIRED_CHECKS = [
  { name: "Validate solution headers", applies: (f) => f.startsWith("solutions/") },
  { name: "Validate solution tests", applies: (f) => f.startsWith("solutions/") || f.startsWith("tests/") },
  { name: "Check automation", applies: (f) => f.startsWith(".github/") || f.startsWith("scripts/") },
];

const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);
// GitHub stopped these, the contributor did nothing wrong. They need a re-run.
const INTERRUPTED = new Set(["CANCELLED", "STALE", "STARTUP_FAILURE"]);

const PR_FIELDS = `
  number title body isDraft state mergeable headRefOid baseRefName
  author { login __typename }
  labels(first: 50) { nodes { name } }
  files(first: 100) { totalCount nodes { path } }
  latestOpinionatedReviews(first: 50) { nodes { state author { login } commit { oid } } }
  commits(last: 1) { nodes { commit {
    oid
    checkSuites(first: 50) { nodes { conclusion } }
    statusCheckRollup { contexts(first: 100) { nodes {
      __typename
      ... on CheckRun { name status conclusion startedAt
        checkSuite { workflowRun { databaseId workflow { name } } } }
      ... on StatusContext { context state createdAt }
    } } }
  } } }`;

const LIST_QUERY = `query($owner: String!, $repo: String!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequests(states: OPEN, baseRefName: "${BASE_BRANCH}", first: 20, after: $cursor,
                 orderBy: { field: CREATED_AT, direction: ASC }) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PR_FIELDS} }
    }
  }
}`;

const ONE_QUERY = `query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { ${PR_FIELDS} } }
}`;

/** Keep the newest result per check, so an old cancelled run cannot block a PR. */
function latestChecks(pr) {
  const nodes = pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts?.nodes || [];
  const newest = new Map();
  for (const node of nodes) {
    let check;
    if (node.__typename === "StatusContext") {
      const done = !["PENDING", "EXPECTED"].includes(node.state);
      check = {
        name: node.context,
        workflow: "",
        done,
        conclusion: node.state === "SUCCESS" ? "SUCCESS" : "FAILURE",
        runId: null,
        time: Date.parse(node.createdAt) || 0,
      };
    } else {
      const run = node.checkSuite?.workflowRun;
      check = {
        name: node.name,
        workflow: run?.workflow?.name || "",
        done: node.status === "COMPLETED",
        conclusion: node.conclusion || "",
        runId: run?.databaseId || null,
        // A queued check has no start time yet, so it is the newest one.
        time: node.startedAt ? Date.parse(node.startedAt) : Infinity,
      };
    }
    if (ADVISORY_WORKFLOWS.has(check.workflow)) continue;
    const key = `${check.workflow}/${check.name}`;
    const previous = newest.get(key);
    const newer =
      !previous ||
      check.time > previous.time ||
      (check.time === previous.time && (check.runId || 0) >= (previous.runId || 0));
    if (newer) newest.set(key, check);
  }
  return [...newest.values()];
}

/** Turn raw PR data into one clear picture. This function has no side effects. */
function evaluate(pr, approvers) {
  const allowed = new Set(approvers.map((a) => a.toLowerCase()));
  const reviews = (pr.latestOpinionatedReviews?.nodes || []).filter((r) =>
    allowed.has((r.author?.login || "").toLowerCase())
  );
  const approvals = reviews.filter((r) => r.state === "APPROVED");
  const changesRequested = reviews.some((r) => r.state === "CHANGES_REQUESTED");
  // An approval only counts for the exact commit that was reviewed. Without this,
  // someone could push different code after the approval and have it merged.
  const approvedHead = approvals.some((r) => r.commit?.oid === pr.headRefOid);

  const checks = latestChecks(pr);
  const files = (pr.files?.nodes || []).map((f) => f.path);
  const missing = REQUIRED_CHECKS.filter((rule) => files.some(rule.applies))
    .map((rule) => rule.name)
    .filter((name) => !checks.some((c) => c.name === name && c.workflow === name));
  const suites = pr.commits?.nodes?.[0]?.commit?.checkSuites?.nodes || [];

  return {
    approved: approvedHead && !changesRequested,
    staleApproval: approvals.length > 0 && !approvedHead && !changesRequested,
    changesRequested,
    conflict: pr.mergeable === "CONFLICTING",
    failed: checks.filter((c) => c.done && !PASSED.has(c.conclusion) && !INTERRUPTED.has(c.conclusion)),
    interrupted: checks.filter((c) => c.done && INTERRUPTED.has(c.conclusion)),
    pending: checks.filter((c) => !c.done),
    missing,
    runsNeedApproval: suites.some((s) => s.conclusion === "ACTION_REQUIRED"),
  };
}

const checksPassed = (s) =>
  !s.failed.length && !s.interrupted.length && !s.pending.length && !s.missing.length;

/** Which status label fits. null = no label, undefined = leave it as it is. */
function wantedLabel(pr, s) {
  if (pr.isDraft) return null;
  if (s.conflict || s.failed.length || s.changesRequested) return LABELS.work.name;
  if (checksPassed(s) || s.runsNeedApproval) return LABELS.ready.name;
  return undefined;
}

const names = (checks) => checks.map((c) => `\`${c.name}\``).join(", ");

/** Plain-English note for the contributor, or null when there is nothing to do. */
function statusNote(pr, s) {
  const hi = `Hi @${pr.author?.login || "there"},`;
  if (s.conflict) {
    return [
      `${hi} your pull request has a **merge conflict**. This means the same lines also changed in \`${BASE_BRANCH}\`.`,
      "",
      "1. Open this pull request and click **Resolve conflicts** near the bottom.",
      "2. Keep the correct lines. Delete the lines with `<<<<<<<`, `=======` and `>>>>>>>`.",
      "3. Click **Mark as resolved**, then **Commit merge**.",
      "",
      "Please do not close this pull request. If you are not sure, ask here and we will help.",
    ].join("\n");
  }
  if (s.approved && s.failed.length) {
    return [
      `${hi} your pull request is approved, but a check is red: ${names(s.failed)}.`,
      "",
      "1. Click **Details** next to the red check to see the problem.",
      "2. Fix it and push to this **same branch**.",
      "3. The maintainer will look at the new change.",
    ].join("\n");
  }
  if (s.staleApproval) {
    return `${hi} you added new commits after the approval, so the maintainer needs to check them again. You do not need to do anything now.`;
  }
  return null;
}

/** Remove text that would make GitHub skip the workflows that run after a merge. */
const stripSkipTokens = (text) =>
  (text || "")
    .replace(/\[(?:skip ci|ci skip|no ci|skip actions|actions skip)\]/gi, "")
    .replace(/^\s*skip-checks\s*:\s*true\s*$/gim, "");

/** Build the commit text: PR description without template parts, plus co-author. */
function commitText(pr, commits, coauthor) {
  const title = `${stripSkipTokens(pr.title).replace(/\s+/g, " ").trim()} (#${pr.number})`;
  const body = stripSkipTokens(pr.body)
    .replace(/\r\n/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^## (?:Checklist|What happens next)\b[\s\S]*?(?=^## |$(?![\s\S]))/gm, "")
    .replace(/^Describe what this pull request changes\.\s*$/gm, "")
    .replace(/^Closes #\s*$/gm, "")
    .replace(/^## .*\n+(?=## |$(?![\s\S]))/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const author = pr.author?.login || "";
  const isSelf = author.toLowerCase() === coauthor.login.toLowerCase();
  const listed = [body, ...commits.map((c) => c.commit?.message || "")].some((m) =>
    m.toLowerCase().includes(`<${coauthor.email.toLowerCase()}>`)
  );
  const parts = body ? [body] : [];
  if (!isSelf && !isBot(pr.author) && !listed) {
    parts.push(`Co-authored-by: ${coauthor.name} <${coauthor.email}>`);
  }
  return { title, message: parts.join("\n\n") };
}

/** Workflows that GitHub does not start by itself after a merge with GITHUB_TOKEN. */
function followUps(mergedPrs, beforeSha) {
  const list = [];
  for (const pr of mergedPrs) {
    const inputs = { pr_number: String(pr.number) };
    list.push({ workflow_id: "pr-merged-thanks.yml", inputs });
    list.push({ workflow_id: "pr-thanks-returning.yml", inputs });
  }
  const files = mergedPrs.flatMap((pr) => (pr.files?.nodes || []).map((f) => f.path));
  const partial = mergedPrs.some((pr) => (pr.files?.totalCount || 0) > (pr.files?.nodes || []).length);
  const touches = (...prefixes) => partial || files.some((f) => prefixes.some((p) => f.startsWith(p)));
  const range = { before_sha: beforeSha || "" };

  list.push({ workflow_id: "update-contributors.yml", inputs: {} });
  if (touches("solutions/", "tests/", "scripts/difficulty.py", "scripts/solution_files.py", ".github/scripts/generate-index.py")) {
    list.push({ workflow_id: "update-index.yml", inputs: {} });
  }
  if (touches("solutions/", "scripts/difficulty.py", "scripts/generate_topics_index.py")) {
    list.push({ workflow_id: "update-topics.yml", inputs: {} });
  }
  if (touches("solutions/")) list.push({ workflow_id: "auto-create-issue.yml", inputs: range });
  if (touches("solutions/", "tests/")) list.push({ workflow_id: "auto-create-failing-test-issues.yml", inputs: range });
  list.push({ workflow_id: "auto-recreate-issues.yml", inputs: {} });
  return list;
}

class AutoMerger {
  constructor({ github, context, core, env, fetch: fetchFn, sleep }) {
    this.github = github;
    this.core = core;
    this.owner = context.repo.owner;
    this.repo = context.repo.repo;
    this.env = env;
    this.fetch = fetchFn;
    this.sleep = sleep;
    this.at = { owner: this.owner, repo: this.repo };
    this.approvers = (env.AUTO_MERGE_APPROVERS || this.owner).split(/[\s,]+/).filter(Boolean);
    this.coauthor = { login: env.COAUTHOR_LOGIN, name: env.COAUTHOR_NAME, email: env.COAUTHOR_EMAIL };
    this.labelsReady = false;
    this.report = [];
    this.mergedByBot = [];
    this.beforeSha = "";
  }

  log(pr, text) {
    this.core.info(`#${pr.number}: ${text}`);
    this.report.push([`#${pr.number}`, text]);
  }

  /** Run a side task. If it fails, warn and go on: it must not stop a merge. */
  async soft(what, task) {
    try {
      return await task();
    } catch (err) {
      this.core.warning(`Could not ${what}: ${err.message}`);
      return null;
    }
  }

  async fillFiles(pr) {
    if ((pr.files?.totalCount || 0) <= (pr.files?.nodes || []).length) return;
    const files = await this.github.paginate(this.github.rest.pulls.listFiles, {
      ...this.at, pull_number: pr.number, per_page: 100,
    });
    pr.files.nodes = files.map((f) => ({ path: f.filename }));
  }

  async openPrs() {
    const prs = [];
    let cursor = null;
    do {
      const data = await this.github.graphql(LIST_QUERY, { ...this.at, cursor });
      const page = data.repository.pullRequests;
      prs.push(...page.nodes.filter(Boolean));
      cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (cursor);
    return prs;
  }

  async onePr(number) {
    const data = await this.github.graphql(ONE_QUERY, { ...this.at, number });
    return data.repository.pullRequest;
  }

  async syncLabel(pr, wanted) {
    if (wanted === undefined) return;
    const current = new Set((pr.labels?.nodes || []).map((l) => l.name));
    for (const { name } of Object.values(LABELS)) {
      if (name !== wanted && current.has(name)) {
        await this.github.rest.issues.removeLabel({ ...this.at, issue_number: pr.number, name });
      }
    }
    if (!wanted || current.has(wanted)) return;
    if (!this.labelsReady) {
      for (const label of Object.values(LABELS)) {
        try {
          await this.github.rest.issues.createLabel({ ...this.at, ...label });
        } catch (err) {
          if (err.status !== 422) throw err; // 422 = the label already exists
        }
      }
      this.labelsReady = true;
    }
    await this.github.rest.issues.addLabels({ ...this.at, issue_number: pr.number, labels: [wanted] });
  }

  /** The maintainer approved this commit, so also allow its waiting check runs. */
  async approveWaitingRuns(pr) {
    const { data } = await this.github.rest.actions.listWorkflowRunsForRepo({
      ...this.at, head_sha: pr.headRefOid, status: "action_required", per_page: 50,
    });
    let count = 0;
    for (const run of data.workflow_runs || []) {
      if (run.event !== "pull_request" || run.head_sha !== pr.headRefOid) continue;
      await this.github.rest.actions.approveWorkflowRun({ ...this.at, run_id: run.id });
      count++;
    }
    return count;
  }

  async rerunInterrupted(checks) {
    const ids = [...new Set(checks.map((c) => c.runId).filter(Boolean))];
    let count = 0;
    for (const run_id of ids) {
      const { data: run } = await this.github.rest.actions.getWorkflowRun({ ...this.at, run_id });
      if (run.run_attempt >= MAX_RUN_ATTEMPTS) continue;
      await this.github.rest.actions.reRunWorkflow({ ...this.at, run_id });
      count++;
    }
    return count;
  }

  /** Merge as the maintainer when MERGE_TOKEN is set, else as github-actions. */
  async callMerge(params) {
    const token = this.env.MERGE_TOKEN;
    if (token) {
      const res = await this.fetch(
        `https://api.github.com/repos/${this.owner}/${this.repo}/pulls/${params.pull_number}/merge`,
        {
          method: "PUT",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
          },
          body: JSON.stringify({
            sha: params.sha,
            merge_method: params.merge_method,
            commit_title: params.commit_title,
            commit_message: params.commit_message,
          }),
        }
      );
      if (res.ok) return "maintainer";
      const data = await res.json().catch(() => ({}));
      if (![401, 403, 404].includes(res.status)) {
        throw Object.assign(new Error(data.message || `HTTP ${res.status}`), { status: res.status });
      }
      this.core.warning(
        `MERGE_TOKEN was refused (HTTP ${res.status}). It may be expired. Merging as github-actions instead.`
      );
    }
    await this.github.rest.pulls.merge({ ...this.at, ...params });
    return "bot";
  }

  /** Returns { merged, reason }. Retries problems that go away by themselves. */
  async merge(pr) {
    const commits = await this.github.paginate(this.github.rest.pulls.listCommits, {
      ...this.at, pull_number: pr.number, per_page: 100,
    });
    const text = commitText(pr, commits, this.coauthor);
    if (!this.beforeSha) {
      const { data: ref } = await this.github.rest.git.getRef({ ...this.at, ref: `heads/${BASE_BRANCH}` });
      this.beforeSha = ref.object.sha;
    }

    let method = "squash";
    let attempted = false;
    let reason = "GitHub is still preparing the merge";
    for (let attempt = 0; attempt < 6; attempt++) {
      if (attempt) await this.sleep(Math.min(2000 * attempt, 8000));
      const { data: live } = await this.github.rest.pulls.get({ ...this.at, pull_number: pr.number });
      if (live.merged) {
        // Our own merge can succeed even when the answer got lost on the way.
        if (attempted && !this.env.MERGE_TOKEN) this.mergedByBot.push(pr);
        return { merged: attempted, reason: attempted ? `merged (${method})` : "already merged" };
      }
      if (live.state !== "open") return { merged: false, reason: "the pull request is closed" };
      if (live.draft) return { merged: false, reason: "the pull request is a draft" };
      if (live.base.ref !== BASE_BRANCH) return { merged: false, reason: `the target branch is not ${BASE_BRANCH}` };
      if (live.head.sha !== pr.headRefOid) return { merged: false, reason: "new commits were pushed, please check them again" };
      if (live.mergeable === null) continue;
      if (live.mergeable === false) return { merged: false, conflict: true, reason: "there is a merge conflict" };

      try {
        attempted = true;
        const by = await this.callMerge({
          pull_number: pr.number,
          sha: pr.headRefOid,
          merge_method: method,
          commit_title: text.title,
          commit_message: text.message,
        });
        if (by === "bot") this.mergedByBot.push(pr);
        return { merged: true, reason: `merged (${method})` };
      } catch (err) {
        reason = err.message;
        if (err.status === 409) return { merged: false, reason: "new commits were pushed, please check them again" };
        if (err.status === 405 && /squash/i.test(reason) && /not allowed|disabled/i.test(reason)) {
          method = "merge";
          continue;
        }
        // 405: main moved a moment ago. 5xx or no status: network or server problem.
        if (err.status && err.status !== 405 && err.status < 500) return { merged: false, reason };
      }
    }
    return { merged: false, reason };
  }

  async tryMerge(pr) {
    const result = await this.merge(pr);
    if (result.merged) {
      this.log(pr, result.reason);
      await this.soft(`clean up #${pr.number}`, async () => {
        await this.syncLabel(pr, null);
        const old = await findMarkedComment({ github: this.github, ...this.at, number: pr.number, marker: STATUS_MARKER });
        if (old) await this.github.rest.issues.deleteComment({ ...this.at, comment_id: old.id });
      });
    } else {
      this.log(pr, `not merged: ${result.reason}`);
    }
    return result;
  }

  async postStatus(pr, body) {
    if (!body || isBot(pr.author)) return;
    await this.soft(`comment on #${pr.number}`, () =>
      upsertComment({ github: this.github, ...this.at, number: pr.number, marker: STATUS_MARKER, body })
    );
  }

  /** Look at one PR: update its label and note, and merge it when it is ready. */
  async handle(pr) {
    await this.fillFiles(pr);
    const s = evaluate(pr, this.approvers);
    await this.soft(`label #${pr.number}`, () => this.syncLabel(pr, wantedLabel(pr, s)));
    if (pr.isDraft) return;
    await this.postStatus(pr, statusNote(pr, s));
    if (!s.approved || s.conflict || s.failed.length) return;

    if (s.runsNeedApproval) {
      const n = await this.soft(`start the waiting checks of #${pr.number}`, () => this.approveWaitingRuns(pr));
      if (n) return this.log(pr, `approved: started ${n} waiting check(s)`);
      if (n === null) return this.log(pr, "approved: click 'Approve and run' on the pull request");
    }
    if (s.interrupted.length) {
      const n = await this.soft(`re-run checks of #${pr.number}`, () => this.rerunInterrupted(s.interrupted));
      return this.log(pr, n ? `approved: re-started ${n} stopped check(s)` : `approved: please re-run ${names(s.interrupted)}`);
    }
    if (!checksPassed(s)) {
      return this.log(pr, `approved: waiting for ${[names(s.pending), ...s.missing].filter(Boolean).join(", ")}`);
    }
    const result = await this.tryMerge(pr);
    if (result.conflict) {
      await this.postStatus(pr, statusNote(pr, { ...s, conflict: true }));
      await this.soft(`label #${pr.number}`, () => this.syncLabel(pr, LABELS.work.name));
    }
  }

  async sweep() {
    for (const pr of await this.openPrs()) {
      // One broken PR must not stop the others.
      await this.soft(`finish #${pr.number}`, () => this.handle(pr));
    }
  }

  /** Merge one PR because a maintainer asked with /merge or the Actions tab. */
  async command({ number, force }) {
    const pr = await this.onePr(number);
    if (!pr) return { merged: false, reason: "pull request not found" };
    if (pr.state !== "OPEN") return { merged: false, reason: `the pull request is already ${pr.state.toLowerCase()}` };
    if (pr.isDraft) return { merged: false, reason: "the pull request is a draft" };
    if (pr.baseRefName !== BASE_BRANCH) return { merged: false, reason: `the target branch is not ${BASE_BRANCH}` };
    await this.fillFiles(pr);
    const s = evaluate(pr, this.approvers);
    if (s.conflict) return { merged: false, reason: "there is a merge conflict" };
    if (!force && !checksPassed(s)) {
      if (s.failed.length) return { merged: false, reason: `these checks failed: ${names(s.failed)}` };
      const open = [names([...s.pending, ...s.interrupted]), ...s.missing.map((m) => `\`${m}\``)].filter(Boolean);
      return {
        merged: false,
        reason: `these checks are not finished: ${open.join(", ")}. Approve the pull request and it will merge by itself when they pass`,
      };
    }
    return this.tryMerge(pr);
  }

  async finish() {
    if (this.mergedByBot.length) {
      await this.sleep(3000); // Let GitHub close the linked issues first.
      for (const item of followUps(this.mergedByBot, this.beforeSha)) {
        await this.soft(`start ${item.workflow_id}`, () =>
          this.github.rest.actions.createWorkflowDispatch({ ...this.at, ref: BASE_BRANCH, ...item })
        );
      }
    }
    await this.soft("write the summary", () => {
      const summary = this.core.summary.addHeading("Pull request merge", 3);
      if (!this.report.length) return summary.addRaw("No pull request needed a merge.").write();
      return summary
        .addTable([[{ data: "PR", header: true }, { data: "Result", header: true }], ...this.report])
        .write();
    });
  }
}

const hasWriteAccess = async (github, at, username) => {
  try {
    const { data } = await github.rest.repos.getCollaboratorPermissionLevel({ ...at, username });
    return ["admin", "maintain", "write"].includes(data.permission);
  } catch {
    return false;
  }
};

/** Entry point, called from coauthor-merge.yml. */
async function run({ github, context, core, env, fetch: fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const merger = new AutoMerger({ github, context, core, env, fetch: fetchFn, sleep });
  const at = merger.at;

  if (context.eventName === "issue_comment") {
    const { comment, issue } = context.payload;
    const match = /^\/merge(\s+--force)?$/i.exec((comment.body || "").trim());
    if (!match) return;
    const react = (content) =>
      merger.soft("react", () => github.rest.reactions.createForIssueComment({ ...at, comment_id: comment.id, content }));
    const reply = (body) =>
      merger.soft("reply", () => github.rest.issues.createComment({ ...at, issue_number: issue.number, body }));
    if (!(await hasWriteAccess(github, at, comment.user.login))) {
      await react("-1");
      await reply(`@${comment.user.login} only maintainers can use \`/merge\`. Your pull request is safe here. Please wait for the review.`);
      return;
    }
    await react("eyes");
    const result = await merger.command({ number: issue.number, force: Boolean(match[1]) });
    await react(result.merged ? "rocket" : "confused");
    if (!result.merged) await reply(`Not merged: ${result.reason}.`);
  } else if (context.eventName === "workflow_dispatch" && env.INPUT_PR_NUMBER) {
    const number = Number.parseInt(env.INPUT_PR_NUMBER, 10);
    const result = await merger.command({ number, force: env.INPUT_FORCE === "true" });
    if (!result.merged) core.setFailed(`PR #${number} was not merged: ${result.reason}.`);
  } else {
    await merger.sweep();
  }
  await merger.finish();
}

module.exports = {
  run, AutoMerger, evaluate, checksPassed, latestChecks, wantedLabel, statusNote, commitText, followUps,
  ADVISORY_WORKFLOWS, REQUIRED_CHECKS, LIST_QUERY, ONE_QUERY, STATUS_MARKER, LABELS,
};
