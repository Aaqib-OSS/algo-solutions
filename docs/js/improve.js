import { REPO_ROOT_URL } from "./languages.js";

// Must match PLACEHOLDER_AUTHOR in scripts/solution_files.py, which CI rejects.
const PLACEHOLDER_AUTHOR = "your-github-username";
// GitHub drops requests with very long URLs, so long solutions are linked without their code.
const MAX_URL_LENGTH = 7000;
const HASH_COMMENT = new Set(["python", "ruby", "perl", "bash", "sh", "powershell", "gdscript", "r", "elixir"]);
const DASH_COMMENT = new Set(["haskell", "sql", "lua", "ada"]);
const HEADER_LINE = /^\s*(?:#|\/\/|--|\*|;|%)\s*(?:Problem|Source|Topics?|Note|Time|Space|Difficulty|Status)\s*:/i;

function commentPrefix(language) {
    if (HASH_COMMENT.has(language)) return "#";
    if (DASH_COMMENT.has(language)) return "--";
    return "//";
}

function buildDraft(code, language) {
    const note = `${commentPrefix(language)} Note: <say what is better about this version>`;
    const lines = code.split(/\r?\n/).filter((line, i) => i >= 30 || !HEADER_LINE.test(line));
    while (lines.length && !lines[0].trim()) lines.shift();
    // PHP comments only count after the opening tag.
    if (/^\s*<\?php/.test(lines[0] || "")) return [lines[0], note, ...lines.slice(1)].join("\n");
    return [note, "", ...lines].join("\n");
}

/** Folder where improvements to a main solution live. */
export function improvementFolder(mainPath) {
    const [root, language, filename] = mainPath.split("/");
    return `${root}/${language}/improvements/${filename.replace(/\.[^.]+$/, "")}`;
}

/** GitHub's "new file" page, filled in; it forks the repository for visitors who cannot push. */
export function improvementUrl(mainPath, language, code) {
    const ext = mainPath.split(".").pop();
    const base = `${REPO_ROOT_URL}/new/main/${improvementFolder(mainPath)}`;
    const makeUrl = (value) => `${base}?${new URLSearchParams({ filename: `${PLACEHOLDER_AUTHOR}.${ext}`, value })}`;
    const url = makeUrl(buildDraft(code, language));
    return url.length <= MAX_URL_LENGTH ? url : makeUrl(buildDraft("", language));
}
