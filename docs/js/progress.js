/** Solved problems, kept only in this browser. */
const STORAGE_KEY = "algo-solutions:solved";

export function loadSolved() {
    try {
        const ids = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        return new Set(Array.isArray(ids) ? ids : []);
    } catch {
        return new Set();
    }
}

export function setSolved(id, isSolved) {
    // Re-read first so another open tab's changes are not lost.
    const solved = loadSolved();
    if (isSolved) solved.add(id);
    else solved.delete(id);
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...solved]));
    } catch {
        // Storage can be blocked or full; the checkbox still works until the page reloads.
    }
    return solved;
}
