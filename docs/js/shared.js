import { escapeHtml, REPO_ROOT_URL } from "./languages.js";

const SHORT_DIFFICULTY = { Easy: "Easy", Medium: "Med.", Hard: "Hard" };

export function problemHref(path) {
    return `problem.html?file=${encodeURIComponent(path)}`;
}

export function difficultyHtml(problem, { short = false } = {}) {
    const { difficulty, difficultyLabel } = problem;
    if (difficulty === "Unspecified") {
        return short ? `<span class="difficulty" title="Not rated">-</span>` : "";
    }
    const native = difficultyLabel && difficultyLabel.toLowerCase() !== difficulty.toLowerCase() ? difficultyLabel : "";
    const text = short ? SHORT_DIFFICULTY[difficulty] : [difficulty, native && `(${native})`].filter(Boolean).join(" ");
    const title = short && native ? ` title="${escapeHtml(native)}"` : "";
    return `<span class="difficulty difficulty-${difficulty.toLowerCase()}"${title}>${escapeHtml(text)}</span>`;
}

/** Point repository links at the fork when the site is served from one. */
export function updateRepoLinks() {
    document.querySelectorAll("[data-repo-path]").forEach((el) => {
        const path = el.dataset.repoPath;
        el.href = path ? `${REPO_ROOT_URL}/${path}` : REPO_ROOT_URL;
    });
}
