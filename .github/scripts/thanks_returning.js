"use strict";
// A short thank-you for every merged PR after the author's first one.

const { isBot, mergedOrdinal, findMarkedComment, loadMergedPr } = require("./pr_lib.js");

const MARKER = "<!-- returning-thanks -->";
const MILESTONES = new Set([5, 10, 25, 50]);

const MESSAGES = [
  "Your work is now part of the project.",
  "Thank you for coming back to help again.",
  "Each pull request helps other people learn.",
  "We are happy to have you here.",
  "Great work. Other beginners can now learn from it.",
];

const isMilestone = (n) => MILESTONES.has(n) || n % 100 === 0;

function message({ author, ordinal, owner, repo }) {
  const url = `https://github.com/${owner}/${repo}`;
  const lines = isMilestone(ordinal)
    ? [
        `### 🏆 ${ordinal} merged pull requests, @${author}!`,
        "",
        `This is a big step. Thank you for all your time and work on ${repo}.`,
      ]
    : [`🎉 Merged! Thank you, @${author}. ${MESSAGES[ordinal % MESSAGES.length]}`, "", `This is your merged pull request number **${ordinal}** here.`];
  lines.push("", `Want to do more? Pick an [open issue](${url}/issues) or a [solution that needs help](${url}/blob/main/TOPICS.md#solutions-needing-attention).`);
  return lines.join("\n");
}

async function run({ github, context, core, inputNumber }) {
  const { owner, repo } = context.repo;
  const pr = await loadMergedPr({ github, context, owner, repo, inputNumber });
  if (!pr) return core.info("No merged pull request found. Skipping.");
  const author = pr.user.login;
  if (isBot(pr.user) || author.toLowerCase() === owner.toLowerCase()) {
    return core.info(`@${author} is a bot or the owner. Skipping.`);
  }
  const ordinal = await mergedOrdinal({ github, owner, repo, pr });
  if (ordinal === 1) return core.info("First merged pull request. pr-merged-thanks.yml handles it.");
  if (await findMarkedComment({ github, owner, repo, number: pr.number, marker: MARKER })) {
    return core.info("Already thanked. Skipping.");
  }
  await github.rest.issues.createComment({
    owner, repo, issue_number: pr.number, body: `${MARKER}\n${message({ author, ordinal, owner, repo })}`,
  });
  core.info(`Thanked @${author} for merged pull request number ${ordinal}.`);
}

module.exports = { run, message, isMilestone, MARKER };
