"use strict";
// Issue claims (/claim, /unclaim) and the daily check for forgotten work.

const { isBot, findMarkedComment } = require("./pr_lib.js");

const CLAIM_LABEL = "claimed";
const CLAIM_DAYS = 14;
const MAX_CLAIMS = 3;
const REMIND_DAYS = 7;
const REMIND_MARKER = "<!-- pr-reminder -->";
const DAY = 24 * 60 * 60 * 1000;

// Many people can work on these at the same time, so nobody claims them.
const SHARED_TITLES = [
  /^Add a one-line docstring to any /i,
  /^Add your own solution to a problem/i,
  /^Translate an existing /i,
  /^Help document programming problem solutions/i,
  /^Be the first! Add a solution/i,
  /^Add missing Difficulty headers to remaining/i,
];

const hasLabel = (item, name) => (item.labels || []).some((l) => (l.name || l) === name);

async function ensureLabel(github, at) {
  try {
    await github.rest.issues.createLabel({ ...at, name: CLAIM_LABEL, color: "bfd4f2", description: "Someone is working on this" });
  } catch (err) {
    if (err.status !== 422) throw err; // 422 = the label already exists
  }
}

async function handleClaim({ github, context, core }) {
  const at = { owner: context.repo.owner, repo: context.repo.repo };
  const { comment } = context.payload;
  const command = (comment.body || "").trim().toLowerCase();
  if (!["/claim", "/unclaim"].includes(command) || isBot(comment.user)) return;

  const user = comment.user.login;
  const issue_number = context.payload.issue.number;
  const say = (body) => github.rest.issues.createComment({ ...at, issue_number, body });
  // Read the issue again: an earlier claim in the line may have changed it.
  const { data: issue } = await github.rest.issues.get({ ...at, issue_number });
  const assignees = (issue.assignees || []).map((a) => a.login.toLowerCase());
  const mine = assignees.includes(user.toLowerCase());

  if (command === "/unclaim") {
    if (!mine) return say(`@${user} this issue is not assigned to you, so there is nothing to change.`);
    await github.rest.issues.removeAssignees({ ...at, issue_number, assignees: [user] });
    if (assignees.length === 1 && hasLabel(issue, CLAIM_LABEL)) {
      await github.rest.issues.removeLabel({ ...at, issue_number, name: CLAIM_LABEL });
    }
    return say(`Done. Thank you for telling us, @${user}. This issue is free again.`);
  }

  if (issue.state !== "open") return say(`@${user} this issue is already closed. Please pick an [open issue](https://github.com/${at.owner}/${at.repo}/issues).`);
  if (SHARED_TITLES.some((re) => re.test(issue.title.trim()))) {
    return say(`@${user} you do not need to claim this one. Many people can work on it at the same time. Just open your pull request!`);
  }
  if (mine) return say(`@${user} this issue is already yours. Good luck!`);
  if (assignees.length) {
    return say(`Sorry @${user}, someone else is already working on this. Please pick another [open issue](https://github.com/${at.owner}/${at.repo}/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee).`);
  }
  const current = await github.paginate(github.rest.issues.listForRepo, { ...at, state: "open", assignee: user, labels: CLAIM_LABEL, per_page: 100 });
  if (current.length >= MAX_CLAIMS) {
    return say(`@${user} you already have ${current.length} issues. Please finish one first, or write \`/unclaim\` on one of them.`);
  }

  const { data: updated } = await github.rest.issues.addAssignees({ ...at, issue_number, assignees: [user] });
  if (!(updated.assignees || []).some((a) => a.login.toLowerCase() === user.toLowerCase())) {
    core.warning(`GitHub did not allow assigning @${user}.`);
    return say(`@${user} GitHub did not let me assign you, but you can still work on this. Please open your pull request.`);
  }
  await ensureLabel(github, at);
  await github.rest.issues.addLabels({ ...at, issue_number, labels: [CLAIM_LABEL] });
  return say(
    [
      `This issue is yours now, @${user}. Thank you!`,
      "",
      `1. Make your change. New here? Follow the [Getting Started guide](https://github.com/${at.owner}/${at.repo}/blob/main/docs/GETTING_STARTED.md).`,
      `2. Open a pull request and write \`Closes #${issue_number}\` in the description.`,
      "",
      `If you change your mind, write \`/unclaim\`. After ${CLAIM_DAYS} days with no news, the issue becomes free again.`,
    ].join("\n")
  );
}

async function daily({ github, context, core, now = Date.now() }) {
  const at = { owner: context.repo.owner, repo: context.repo.repo };
  const ageDays = (date) => (now - Date.parse(date)) / DAY;
  const open = await github.paginate(github.rest.issues.listForRepo, { ...at, state: "open", per_page: 100 });
  const prs = open.filter((i) => i.pull_request);
  const busy = new Set(prs.map((p) => p.user?.login?.toLowerCase()).filter(Boolean));
  const result = { reminded: [], freed: [] };

  for (const pr of prs) {
    try {
      // Remind only when the author is the one who has to act. Never close the PR.
      if (isBot(pr.user) || !pr.user || !hasLabel(pr, "needs-work") || ageDays(pr.updated_at) < REMIND_DAYS) continue;
      const args = { github, ...at, number: pr.number, marker: REMIND_MARKER };
      if (await findMarkedComment(args)) continue; // One reminder is enough.
      await github.rest.issues.createComment({
        ...at,
        issue_number: pr.number,
        body: [
          REMIND_MARKER,
          `Hi @${pr.user.login}, a friendly reminder: this pull request still needs a small change from you.`,
          "",
          "1. Look at the comments and the red checks on this page.",
          "2. Fix the problem and push to this **same branch**.",
          "",
          "If you are stuck, write your question here. There is no hurry, and we will not close your pull request.",
        ].join("\n"),
      });
      result.reminded.push(pr.number);
    } catch (err) {
      core.warning(`Could not check #${pr.number}: ${err.message}`);
    }
  }

  for (const issue of open.filter((i) => !i.pull_request && hasLabel(i, CLAIM_LABEL))) {
    try {
      const people = (issue.assignees || []).map((a) => a.login);
      if (ageDays(issue.updated_at) < CLAIM_DAYS || people.some((p) => busy.has(p.toLowerCase()))) continue;
      if (people.length) await github.rest.issues.removeAssignees({ ...at, issue_number: issue.number, assignees: people });
      await github.rest.issues.removeLabel({ ...at, issue_number: issue.number, name: CLAIM_LABEL });
      const who = people.map((p) => `@${p}`).join(", ");
      await github.rest.issues.createComment({
        ...at,
        issue_number: issue.number,
        body: `${who ? `${who}, there` : "There"} was no news for ${CLAIM_DAYS} days, so this issue is free again. Still working on it? Write \`/claim\` to take it back.`,
      });
      result.freed.push(issue.number);
    } catch (err) {
      core.warning(`Could not check #${issue.number}: ${err.message}`);
    }
  }
  core.info(`Reminded: ${result.reminded.join(", ") || "none"}. Freed: ${result.freed.join(", ") || "none"}.`);
  return result;
}

module.exports = { handleClaim, daily, SHARED_TITLES };
