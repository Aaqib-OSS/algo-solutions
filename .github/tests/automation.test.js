"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const merge = require("../scripts/auto_merge.js");
const thanks = require("../scripts/thanks_returning.js");
const care = require("../scripts/community_care.js");
const { mergedOrdinal, upsertComment } = require("../scripts/pr_lib.js");

const HEAD = "a".repeat(40);
const check = (name, conclusion = "SUCCESS", extra = {}) => ({
  __typename: "CheckRun", name, status: conclusion ? "COMPLETED" : "IN_PROGRESS", conclusion,
  startedAt: "2027-01-01T00:00:00Z",
  checkSuite: { workflowRun: { databaseId: 1, workflow: { name: extra.workflow || name } } },
  ...extra,
});
const green = () => [check("Validate solution headers"), check("Validate solution tests")];
const review = (state = "APPROVED", login = "Owner", oid = HEAD) => ({ state, author: { login }, commit: { oid } });
const makePr = ({ checks = green(), suites = [], reviews = [review()], files = ["solutions/python/practice1.py"], ...rest } = {}) => ({
  number: 7, title: "Add solution", body: "My change", isDraft: false, state: "OPEN", mergeable: "MERGEABLE",
  headRefOid: HEAD, baseRefName: "main", author: { login: "alice", __typename: "User" },
  labels: { nodes: [] },
  files: { totalCount: files.length, nodes: files.map((f) => ({ path: f })) },
  latestOpinionatedReviews: { nodes: reviews },
  commits: { nodes: [{ commit: { oid: HEAD, checkSuites: { nodes: suites }, statusCheckRollup: { contexts: { nodes: checks } } } }] },
  ...rest,
});

/** A fake GitHub that records every write. */
function fakeGithub({ prs = [], live = {}, mergeErrors = [], comments = [], permission = "admin", lists = {}, runs = [], attempt = 1, issue } = {}) {
  const calls = [];
  const rec = (name, result = {}) => async (args) => { calls.push([name, args]); return { data: typeof result === "function" ? result(args) : result }; };
  const merged = new Set();
  const listIssues = Object.assign(() => {}, { key: "issues" });
  const rest = {
    issues: {
      listForRepo: listIssues, listComments: { key: "comments" },
      get: rec("getIssue", () => issue),
      createComment: rec("comment"), updateComment: rec("updateComment"), deleteComment: rec("deleteComment"),
      createLabel: rec("createLabel"), addLabels: rec("addLabels"), removeLabel: rec("removeLabel"),
      addAssignees: rec("assign", (a) => ({ assignees: a.assignees.map((login) => ({ login })) })),
      removeAssignees: rec("unassign"),
    },
    pulls: {
      listFiles: { key: "files" }, listCommits: { key: "commits" },
      get: async ({ pull_number }) => {
        const seq = live[pull_number];
        const now = Array.isArray(seq) ? (seq.length > 1 ? seq.shift() : seq[0]) : seq;
        return { data: { merged: merged.has(pull_number), state: "open", draft: false, base: { ref: "main" }, head: { sha: HEAD }, mergeable: true, ...now } };
      },
      merge: async (args) => {
        calls.push(["merge", args]);
        const err = mergeErrors.shift();
        if (err) { if (err.landed) merged.add(args.pull_number); throw Object.assign(new Error(err.message), { status: err.status }); }
        merged.add(args.pull_number);
        return { data: {} };
      },
    },
    git: { getRef: async () => ({ data: { object: { sha: "before" } } }) },
    repos: { getCollaboratorPermissionLevel: async () => ({ data: { permission } }) },
    reactions: { createForIssueComment: rec("react") },
    actions: {
      listWorkflowRunsForRepo: rec("listRuns", () => ({ workflow_runs: runs })),
      approveWorkflowRun: rec("approveRun"), reRunWorkflow: rec("rerun"),
      getWorkflowRun: async () => ({ data: { run_attempt: attempt } }),
      createWorkflowDispatch: rec("dispatch"),
    },
  };
  return {
    calls, rest,
    did: (name) => calls.filter(([n]) => n === name).map(([, a]) => a),
    paginate: async (fn) => lists[fn.key] || (fn.key === "comments" ? comments : []),
    graphql: async (q, v) => v.number
      ? { repository: { pullRequest: prs.find((p) => p.number === v.number) || null } }
      : { repository: { pullRequests: { pageInfo: { hasNextPage: false }, nodes: prs } } },
  };
}
const fakeCore = () => {
  const core = { warnings: [], failed: null, info() {}, warning(m) { core.warnings.push(m); }, setFailed(m) { core.failed = m; } };
  const summary = { addHeading: () => summary, addRaw: () => summary, addTable: () => summary, write: async () => {} };
  core.summary = summary;
  return core;
};
const ENV = { COAUTHOR_LOGIN: "Owner", COAUTHOR_NAME: "Owner", COAUTHOR_EMAIL: "owner@example.com" };
async function runMerge(options = {}, { eventName = "workflow_run", payload = {}, env = {}, fetch } = {}) {
  const github = fakeGithub(options);
  const core = fakeCore();
  await merge.run({ github, core, context: { eventName, payload, repo: { owner: "Owner", repo: "r" } }, env: { ...ENV, ...env }, fetch, sleep: async () => {} });
  return { github, core };
}

test("approved and green: squash merge, then start the follow-up workflows", async () => {
  const { github, core } = await runMerge({ prs: [makePr()] });
  const [args] = github.did("merge");
  assert.equal(args.merge_method, "squash");
  assert.equal(args.sha, HEAD);
  assert.match(args.commit_message, /Co-authored-by: Owner <owner@example.com>/);
  const started = github.did("dispatch").map((d) => d.workflow_id);
  for (const w of ["pr-merged-thanks.yml", "pr-thanks-returning.yml", "update-index.yml", "update-topics.yml", "update-contributors.yml", "auto-create-issue.yml", "auto-recreate-issues.yml"]) assert.ok(started.includes(w), w);
  assert.equal(github.did("dispatch").find((d) => d.workflow_id === "auto-create-issue.yml").inputs.before_sha, "before");
  assert.deepEqual(core.warnings, []);
});

const never = {
  "no approval": { reviews: [] },
  "approval from someone else": { reviews: [review("APPROVED", "mallory")] },
  "approval of older code": { reviews: [review("APPROVED", "Owner", "b".repeat(40))] },
  "owner requested changes": { reviews: [review("CHANGES_REQUESTED")] },
  "approval was dismissed": { reviews: [review("DISMISSED")] },
  "draft": { isDraft: true },
  "conflict": { mergeable: "CONFLICTING" },
  "failed check": { checks: [check("Validate solution headers"), check("Validate solution tests", "FAILURE")] },
  "timed out check": { checks: [check("Validate solution headers"), check("Validate solution tests", "TIMED_OUT")] },
  "running check": { checks: [check("Validate solution headers"), check("Validate solution tests", null)] },
  "required check never ran": { checks: [check("Validate solution headers")] },
  "same check name from another workflow": { checks: [check("Validate solution headers"), check("Validate solution tests", "SUCCESS", { workflow: "Fake" })] },
  "unknown workflow failed": { checks: [...green(), check("lint", "FAILURE")] },
  "failed commit status": { checks: [...green(), { __typename: "StatusContext", context: "ext", state: "ERROR", createdAt: "2027-01-01T00:00:00Z" }] },
};
for (const [name, options] of Object.entries(never)) {
  test(`never merges: ${name}`, async () => {
    const { github } = await runMerge({ prs: [makePr(options)] });
    assert.equal(github.did("merge").length, 0);
    assert.equal(github.did("dispatch").length, 0);
  });
}

test("a cancelled advice run or an old cancelled check does not block", async () => {
  const checks = [
    check("Validate solution tests", "CANCELLED", { startedAt: "2026-12-31T00:00:00Z" }), ...green(),
    check("Check PR references and beginner tips", "CANCELLED", { workflow: "Smart PR Feedback & Issue Check" }),
  ];
  const { github } = await runMerge({ prs: [makePr({ checks })] });
  assert.equal(github.did("merge").length, 1);
});

test("docs-only pull requests need no solution checks", async () => {
  const { github } = await runMerge({ prs: [makePr({ checks: [], files: ["README.md"] })] });
  assert.equal(github.did("merge").length, 1);
  assert.ok(!github.did("dispatch").some((d) => d.workflow_id === "update-index.yml"));
});

test("approval starts held checks, but only for the approved commit", async () => {
  const runs = [{ id: 1, event: "pull_request", head_sha: HEAD }, { id: 2, event: "pull_request", head_sha: "other" }, { id: 3, event: "push", head_sha: HEAD }];
  const waiting = { checks: [], suites: [{ conclusion: "ACTION_REQUIRED" }] };
  const yes = await runMerge({ prs: [makePr(waiting)], runs });
  assert.deepEqual(yes.github.did("approveRun").map((a) => a.run_id), [1]);
  assert.equal(yes.github.did("merge").length, 0);
  const no = await runMerge({ prs: [makePr({ ...waiting, reviews: [] })], runs });
  assert.equal(no.github.did("approveRun").length, 0);
});

test("re-runs a cancelled check, but not forever", async () => {
  const checks = [check("Validate solution headers"), check("Validate solution tests", "CANCELLED")];
  assert.equal((await runMerge({ prs: [makePr({ checks })] })).github.did("rerun").length, 1);
  assert.equal((await runMerge({ prs: [makePr({ checks })], attempt: 3 })).github.did("rerun").length, 0);
});

test("retries while main moves and while GitHub computes the merge", async () => {
  const { github } = await runMerge({
    prs: [makePr()], live: { 7: [{ mergeable: null }, {}] },
    mergeErrors: [{ status: 405, message: "Base branch was modified. Review and try the merge again." }, { status: 502, message: "Bad gateway" }],
  });
  assert.equal(github.did("merge").length, 3);
  assert.ok(github.did("dispatch").length > 0);
});

test("a merge that landed but lost its answer still gets the follow-ups", async () => {
  const { github } = await runMerge({ prs: [makePr()], mergeErrors: [{ status: 502, message: "x", landed: true }] });
  assert.equal(github.did("merge").length, 1);
  assert.ok(github.did("dispatch").length > 0);
});

test("stops when new commits arrive during the merge", async () => {
  const { github } = await runMerge({ prs: [makePr()], live: { 7: { head: { sha: "new" } } } });
  assert.equal(github.did("merge").length, 0);
  const second = await runMerge({ prs: [makePr()], mergeErrors: [{ status: 409, message: "Head branch was modified" }] });
  assert.equal(second.github.did("merge").length, 1);
});

test("one broken pull request does not stop the next; follow-ups run once", async () => {
  const prs = [makePr({ number: 1 }), makePr({ number: 2 }), makePr({ number: 3 })];
  const { github, core } = await runMerge({ prs, mergeErrors: [{ status: 403, message: "workflows permission" }] });
  assert.deepEqual(github.did("merge").map((m) => m.pull_number), [1, 2, 3]);
  assert.equal(github.did("dispatch").filter((d) => d.workflow_id === "update-index.yml").length, 1);
  assert.equal(github.did("dispatch").filter((d) => d.workflow_id === "pr-thanks-returning.yml").length, 2);
  assert.equal(core.failed, null);
});

test("MERGE_TOKEN merges as the maintainer and does not start workflows twice", async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push([url, JSON.parse(init.body)]); return { ok: true }; };
  const { github } = await runMerge({ prs: [makePr()] }, { env: { MERGE_TOKEN: "t" }, fetch });
  assert.equal(sent[0][1].merge_method, "squash");
  assert.equal(github.did("merge").length, 0);
  assert.equal(github.did("dispatch").length, 0);
});

test("an expired MERGE_TOKEN falls back to github-actions", async () => {
  const fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: "Bad credentials" }) });
  const { github, core } = await runMerge({ prs: [makePr()] }, { env: { MERGE_TOKEN: "t" }, fetch });
  assert.equal(github.did("merge").length, 1);
  assert.ok(github.did("dispatch").length > 0);
  assert.match(core.warnings[0], /expired/);
});

test("labels and notes", async () => {
  const label = (o) => { const p = makePr(o); return merge.wantedLabel(p, merge.evaluate(p, ["Owner"])); };
  assert.equal(label({ reviews: [] }), "ready-to-approve");
  assert.equal(label({ reviews: [], checks: [], suites: [{ conclusion: "ACTION_REQUIRED" }] }), "ready-to-approve");
  assert.equal(label({ mergeable: "CONFLICTING" }), "needs-work");
  assert.equal(label({ checks: [check("Validate solution tests", "FAILURE")] }), "needs-work");
  assert.equal(label({ checks: [check("Validate solution tests", null)] }), undefined);
  assert.equal(label({ isDraft: true }), null);
  const { github } = await runMerge({ prs: [makePr({ mergeable: "CONFLICTING", labels: { nodes: [{ name: "ready-to-approve" }] } })] });
  assert.equal(github.did("removeLabel")[0].name, "ready-to-approve");
  assert.deepEqual(github.did("addLabels")[0].labels, ["needs-work"]);
  assert.match(github.did("comment")[0].body, /Resolve conflicts/);
});

test("/merge command", async () => {
  const say = (body, login = "Owner") => ({ eventName: "issue_comment", payload: { issue: { number: 7 }, comment: { id: 1, body, user: { login } } } });
  const unapproved = () => [makePr({ reviews: [] })];
  assert.equal((await runMerge({ prs: unapproved() }, say("/merge"))).github.did("merge").length, 1);
  const stranger = await runMerge({ prs: unapproved(), permission: "read" }, say("/merge", "mallory"));
  assert.equal(stranger.github.did("merge").length, 0);
  assert.match(stranger.github.did("comment")[0].body, /only maintainers/);
  assert.equal((await runMerge({ prs: unapproved() }, say("/merge please"))).github.calls.length, 0);
  const red = () => [makePr({ checks: [check("Validate solution tests", "FAILURE")] })];
  const refused = await runMerge({ prs: red() }, say("/merge"));
  assert.equal(refused.github.did("merge").length, 0);
  assert.match(refused.github.did("comment")[0].body, /checks failed/);
  assert.equal((await runMerge({ prs: red() }, say("/merge --force"))).github.did("merge").length, 1);
});

test("commit text drops template parts and skip-ci words, keeps the description", () => {
  const body = fs.readFileSync(path.join(__dirname, "../PULL_REQUEST_TEMPLATE.md"), "utf8")
    .replace("Describe what this pull request changes.", "Uses two pointers.").replace("Closes #", "Closes #12");
  const text = merge.commitText(makePr({ title: "Add x [skip ci]", body }), [], { login: "Owner", name: "Owner", email: "owner@example.com" });
  assert.equal(text.title, "Add x (#7)");
  assert.equal(text.message, "## Summary\n\nUses two pointers.\n\n## Related issue\n\nCloses #12\n\nCo-authored-by: Owner <owner@example.com>");
  const co = { login: "Owner", name: "Owner", email: "owner@example.com" };
  assert.equal(merge.commitText(makePr({ body: null, author: { login: "owner" } }), [], co).message, "");
  assert.equal(merge.commitText(makePr({ body: "" }), [{ commit: { message: "x\n\nCo-authored-by: O <owner@example.com>" } }], co).message, "");
});

test("bulk merges: every pull request gets its own number, exactly one is the first", async () => {
  const time = "2027-01-01T00:00:00Z";
  const items = [5, 6, 7].map((number) => ({ number, pull_request: { merged_at: time } }));
  items.push({ number: 4, pull_request: { merged_at: null } }, { number: 3 });
  const github = fakeGithub({ lists: { issues: items } });
  const numbers = [];
  for (const number of [7, 5, 6]) numbers.push(await mergedOrdinal({ github, owner: "o", repo: "r", pr: { number, merged_at: time, user: { login: "a" } } }));
  assert.deepEqual(numbers, [3, 1, 2]);
});

test("returning thank-you: posts once, skips first PR, owner, bots and unmerged", async () => {
  const go = async ({ login = "alice", merged_at = "2027-01-02T00:00:00Z", earlier = 1, comments = [], type = "User" } = {}) => {
    const issues = Array.from({ length: earlier }, (_, i) => ({ number: i + 1, pull_request: { merged_at: "2027-01-01T00:00:00Z" } }));
    const github = fakeGithub({ lists: { issues }, comments });
    await thanks.run({ github, core: fakeCore(), context: { repo: { owner: "Owner", repo: "r" }, payload: { pull_request: { number: 900, merged_at, user: { login, type } } } } });
    return github.did("comment");
  };
  assert.match((await go())[0].body, /number \*\*2\*\*/);
  assert.match((await go({ earlier: 9 }))[0].body, /10 merged pull requests/);
  for (const o of [{ earlier: 0 }, { login: "owner" }, { type: "Bot" }, { merged_at: null }, { comments: [{ user: { type: "Bot" }, body: thanks.MARKER }] }]) assert.equal((await go(o)).length, 0);
});

test("markers pasted by a person are ignored", async () => {
  const github = fakeGithub({ comments: [{ id: 1, user: { type: "User" }, body: "<!-- m -->" }] });
  assert.equal(await upsertComment({ github, owner: "o", repo: "r", number: 1, marker: "<!-- m -->", body: "x" }), "created");
});

test("/claim and /unclaim", async () => {
  const claim = async (issue, body = "/claim", lists = {}) => {
    const github = fakeGithub({ issue: { state: "open", title: "Fix it", assignees: [], labels: [], ...issue }, lists });
    await care.handleClaim({ github, core: fakeCore(), context: { repo: { owner: "Owner", repo: "r" }, payload: { issue: { number: 5 }, comment: { body, user: { login: "alice" } } } } });
    return github;
  };
  assert.equal((await claim({})).did("assign").length, 1);
  assert.match((await claim({ assignees: [{ login: "bob" }] })).did("comment")[0].body, /someone else/);
  assert.match((await claim({ title: "Translate an existing Python solution into another language" })).did("comment")[0].body, /do not need to claim/);
  assert.match((await claim({ state: "closed" })).did("comment")[0].body, /closed/);
  assert.equal((await claim({}, "/claim", { issues: [1, 2, 3] })).did("assign").length, 0);
  assert.equal((await claim({}, "/claiming")).calls.length, 0);
  const free = await claim({ assignees: [{ login: "Alice" }], labels: [{ name: "claimed" }] }, "/unclaim");
  assert.equal(free.did("unassign").length, 1);
  assert.equal(free.did("removeLabel").length, 1);
});

test("daily check reminds once and frees old claims", async () => {
  const old = "2026-12-01T00:00:00Z";
  const pr = (number, o = {}) => ({ number, pull_request: {}, user: { login: `u${number}` }, labels: [{ name: "needs-work" }], updated_at: old, ...o });
  const issue = (number, login) => ({ number, labels: [{ name: "claimed" }], assignees: [{ login }], updated_at: old, user: { login: "x" } });
  const issues = [pr(1), pr(2, { labels: [] }), pr(3, { updated_at: "2027-01-01T00:00:00Z" }), issue(10, "gone"), issue(11, "u1")];
  const github = fakeGithub({ lists: { issues } });
  const result = await care.daily({ github, core: fakeCore(), now: Date.parse("2027-01-02T00:00:00Z"), context: { repo: { owner: "o", repo: "r" } } });
  assert.deepEqual(result, { reminded: [1], freed: [10] });
});
