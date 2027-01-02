"use strict";
// Small helpers shared by the pull request workflows.

const isBot = (user) =>
  user?.type === "Bot" || user?.__typename === "Bot" || /\[bot\]|(-bot$)|(^bot-)/i.test(user?.login || "");

/**
 * Position of this merged PR among the author's merged PRs (1 = first ever).
 * It uses merge time, not "how many are merged now", so merging many PRs at
 * once still gives every PR its own number.
 */
async function mergedOrdinal({ github, owner, repo, pr }) {
  const items = await github.paginate(github.rest.issues.listForRepo, {
    owner,
    repo,
    creator: pr.user.login,
    state: "closed",
    per_page: 100,
  });
  const mine = Date.parse(pr.merged_at);
  const earlier = items.filter((item) => {
    const mergedAt = item.pull_request?.merged_at;
    if (!mergedAt || item.number === pr.number) return false;
    const time = Date.parse(mergedAt);
    return time < mine || (time === mine && item.number < pr.number);
  });
  return earlier.length + 1;
}

/** Find a comment written by a bot that holds the hidden marker. */
async function findMarkedComment({ github, owner, repo, number, marker }) {
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number: number,
    per_page: 100,
  });
  // Only trust bot comments: anyone can paste the marker text.
  return comments.find((c) => c.user?.type === "Bot" && (c.body || "").includes(marker)) || null;
}

/** Keep one comment per marker: create it, or update it when the text changed. */
async function upsertComment({ github, owner, repo, number, marker, body }) {
  const existing = await findMarkedComment({ github, owner, repo, number, marker });
  const text = `${marker}\n${body}`;
  if (!existing) {
    await github.rest.issues.createComment({ owner, repo, issue_number: number, body: text });
    return "created";
  }
  if ((existing.body || "").trim() === text.trim()) return "unchanged";
  await github.rest.issues.updateComment({ owner, repo, comment_id: existing.id, body: text });
  return "updated";
}

/** Load the merged PR for a pull_request_target or workflow_dispatch run. */
async function loadMergedPr({ github, context, owner, repo, inputNumber }) {
  let pr = context.payload.pull_request;
  if (!pr) {
    const number = Number.parseInt(inputNumber || "", 10);
    if (!Number.isInteger(number) || number <= 0) return null;
    ({ data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: number }));
  }
  if (!pr.merged_at || !pr.user?.login) return null;
  return pr;
}

module.exports = { isBot, mergedOrdinal, findMarkedComment, upsertComment, loadMergedPr };
