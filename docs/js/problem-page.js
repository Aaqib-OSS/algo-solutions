import { SolutionStore } from "./data-store.js";
import { renderHighlightedCode } from "./highlighter.js";
import { ICONS } from "./icons.js";
import { improvementFolder, improvementUrl } from "./improve.js";
import { escapeHtml, getLanguageLabel, isSafeHttpUrl, repoFileUrl } from "./languages.js";
import { loadSolved, setSolved } from "./progress.js";
import { difficultyHtml, updateRepoLinks } from "./shared.js";

const workspace = document.getElementById("workspace");
const store = new SolutionStore();
let problem = null;
let active = null;
let other = null;
let isComparing = false;

const versionName = (v) => (v.author ? `${v.author}'s version` : "Main solution");
const findVersion = (path) => problem.versions.find((v) => v.path === path);

/** Return to the filtered list the reader came from, when there is one. */
function backHref() {
    try {
        const from = new URL(document.referrer);
        const home = new URL("./", window.location.href);
        if (from.origin === home.origin && [home.pathname, `${home.pathname}index.html`].includes(from.pathname)) return from.href;
    } catch {
        // No referrer.
    }
    return "./";
}
const BACK_HREF = backHref();

function detailsHtml() {
    const source = isSafeHttpUrl(active.source) ? active : problem;
    const platform = source.platform === "Unspecified" ? "the original site" : source.platform;
    const siblings = problem.versions.filter((v) => v.mainPath === active.mainPath);
    const main = findVersion(active.mainPath);

    return `
        <section class="panel details">
            <a class="back" href="${escapeHtml(BACK_HREF)}">${ICONS.back} All problems</a>
            <h1>${escapeHtml(problem.title)}</h1>
            <p class="meta">
                ${difficultyHtml(problem)}
                ${isSafeHttpUrl(source.source) ? `<a href="${escapeHtml(source.source)}" target="_blank" rel="noopener noreferrer">Read it on ${escapeHtml(platform)} ${ICONS.external}</a>` : ""}
            </p>
            ${problem.topics.length ? `<p class="tags">${problem.topics.map((t) => `<a href="./?topics=${encodeURIComponent(t)}">${escapeHtml(t)}</a>`).join("")}</p>` : ""}
            <label class="option solved-toggle"><input type="checkbox" class="solved-box" id="solvedBox" ${loadSolved().has(problem.id) ? "checked" : ""}> I solved this</label>

            ${active.note ? `<h2>${active.author ? "What this version improves" : "How it works"}</h2><p>${escapeHtml(active.note)}</p>` : ""}

            ${siblings.length > 1 ? `
                <h2>${escapeHtml(getLanguageLabel(active.language))} versions</h2>
                <ul class="versions">${siblings.map((v) => `
                    <li><button type="button" data-open="${escapeHtml(v.path)}" aria-pressed="${v.path === active.path}">
                        <span>${escapeHtml(versionName(v))}</span><span class="count">${v.lines} lines</span>
                    </button></li>`).join("")}
                </ul>` : ""}

            <h2>Know a better way?</h2>
            <p>Add your version next to this one. It goes in your own file, so it can't conflict with anyone else's${main.hasTest ? ", and the existing test checks it for you" : ""}.</p>
            <p><a class="primary-btn" id="improveLink" href="${escapeHtml(repoFileUrl("CONTRIBUTING.md"))}" target="_blank" rel="noopener noreferrer">Submit an improvement</a></p>
            <p class="hint">Saved in <code>${escapeHtml(improvementFolder(active.mainPath))}/</code></p>
        </section>`;
}

function paneHtml(slot, version) {
    let picker;
    if (isComparing) {
        picker = `<select data-slot="${slot}" aria-label="${slot === "active" ? "Left" : "Right"} solution">${problem.versions.map((v) => `<option value="${escapeHtml(v.path)}" ${v.path === version.path ? "selected" : ""}>${escapeHtml(getLanguageLabel(v.language))}${v.author ? ` by ${escapeHtml(v.author)}` : ""}</option>`).join("")}</select>`;
    } else {
        picker = `<div class="tabs" role="group" aria-label="Language">${problem.solutions.map((s) => `<button type="button" data-open="${escapeHtml(s.path)}" aria-pressed="${s.path === version.mainPath}">${escapeHtml(getLanguageLabel(s.language))}</button>`).join("")}</div>`;
    }
    const compare = slot === "active" && problem.versions.length > 1
        ? `<button type="button" data-compare aria-pressed="${isComparing}">${ICONS.split} ${isComparing ? "Stop comparing" : "Compare"}</button>`
        : "";
    const test = version.testPath
        ? `<a href="${escapeHtml(repoFileUrl(version.testPath))}" target="_blank" rel="noopener noreferrer">Test</a>`
        : "";

    return `
        <section class="panel code-panel" aria-label="${escapeHtml(getLanguageLabel(version.language))} code">
            <div class="code-bar">
                ${picker}
                <div class="code-actions">
                    ${compare}${test}
                    <a href="${escapeHtml(repoFileUrl(version.path))}" target="_blank" rel="noopener noreferrer">GitHub</a>
                    <button type="button" data-copy="${escapeHtml(version.path)}">${ICONS.copy} <span aria-live="polite">Copy</span></button>
                </div>
            </div>
            <div class="code-scroll" data-code="${slot}" tabindex="0" role="region" aria-label="Source code"></div>
        </section>`;
}

async function fillCode(slot, version) {
    const target = workspace.querySelector(`[data-code="${slot}"]`);
    try {
        const code = await store.getCode(version.path);
        // The reader may have switched versions while this one was loading.
        if (target.isConnected) target.innerHTML = renderHighlightedCode(code, version.language);
    } catch (error) {
        console.error(error);
        if (target.isConnected) target.innerHTML = `<p class="message">The code did not load. <a href="${escapeHtml(repoFileUrl(version.path))}">Open it on GitHub</a>.</p>`;
    }
}

async function fillImproveLink() {
    const link = document.getElementById("improveLink");
    if (!link) return;
    try {
        const code = await store.getCode(active.path);
        if (link.isConnected) link.href = improvementUrl(active.mainPath, active.language, code);
    } catch {
        // The link keeps pointing at the written instructions.
    }
}

function render() {
    workspace.classList.toggle("is-comparing", isComparing);
    workspace.innerHTML = isComparing
        ? paneHtml("active", active) + paneHtml("other", other)
        : detailsHtml() + paneHtml("active", active);
    fillCode("active", active);
    if (isComparing) fillCode("other", other);
    else fillImproveLink();
}

function open(path) {
    active = findVersion(path);
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ file: path });
    window.history.replaceState(null, "", url);
    render();
}

async function copy(button) {
    const label = button.querySelector("span");
    try {
        await navigator.clipboard.writeText(await store.getCode(button.dataset.copy));
        label.textContent = "Copied";
    } catch {
        label.textContent = "Copy failed";
    }
    setTimeout(() => { label.textContent = "Copy"; }, 1600);
}

function bindEvents() {
    workspace.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button) return;
        if (button.dataset.open) {
            const { open: path } = button.dataset;
            open(path);
            workspace.querySelector(`[data-open="${CSS.escape(path)}"]`)?.focus();
        } else if (button.dataset.copy) {
            copy(button);
        } else if ("compare" in button.dataset) {
            isComparing = !isComparing;
            other = problem.versions.find((v) => v.language !== active.language)
                || problem.versions.find((v) => v.path !== active.path);
            render();
            workspace.querySelector("[data-compare]").focus();
        }
    });
    workspace.addEventListener("change", (e) => {
        if (e.target.id === "solvedBox") {
            setSolved(problem.id, e.target.checked);
        } else if (e.target.dataset.slot === "active") {
            open(e.target.value);
            workspace.querySelector('[data-slot="active"]').focus();
        } else if (e.target.dataset.slot === "other") {
            other = findVersion(e.target.value);
            render();
            workspace.querySelector('[data-slot="other"]').focus();
        }
    });
}

async function init() {
    updateRepoLinks();
    try {
        await store.loadIndex();
    } catch (error) {
        console.error(error);
        workspace.innerHTML = `<p class="message">This problem did not load. Refresh the page to try again.</p>`;
        return;
    }
    const params = new URLSearchParams(window.location.search);
    const found = store.findByPath(params.get("file") || params.get("open") || "");
    if (!found) {
        workspace.innerHTML = `<p class="message">This solution was moved or removed. <a href="./">Browse all problems</a>.</p>`;
        return;
    }
    problem = found.problem;
    active = found.version;
    document.title = `${problem.title} | algo-solutions`;
    bindEvents();
    render();
}

init();
