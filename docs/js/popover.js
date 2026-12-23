/** Toggle a panel from a button; closes on Escape, outside click, or focus leaving it. */
export function bindPopover(button, panel) {
    const setOpen = (open) => {
        panel.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
    };

    button.addEventListener("click", () => {
        setOpen(panel.hidden);
        if (!panel.hidden) panel.querySelector("input:checked, input, button")?.focus();
    });
    document.addEventListener("pointerdown", (e) => {
        if (!panel.hidden && !panel.parentElement.contains(e.target)) setOpen(false);
    });
    panel.parentElement.addEventListener("focusout", (e) => {
        if (e.relatedTarget && !panel.parentElement.contains(e.relatedTarget)) setOpen(false);
    });
    panel.parentElement.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !panel.hidden) {
            setOpen(false);
            button.focus();
        }
    });
}
