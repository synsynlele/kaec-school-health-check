// Executed before the first painted application content; no personal data stored.
export const appearanceBootScript = `(() => {
  let choice = "system";
  try {
    const saved = localStorage.getItem("khpos-appearance");
    if (saved === "light" || saved === "dark") choice = saved;
  } catch {}
  document.documentElement.dataset.appearance = choice;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const preference = document.documentElement.dataset.appearance;
    document.documentElement.dataset.theme =
      preference === "dark" || (preference === "system" && media.matches) ? "dark" : "light";
  };
  apply();
  media.addEventListener?.("change", apply);
  window.addEventListener("storage", event => {
    if (event.key !== "khpos-appearance" && event.key !== null) return;
    const value = event.newValue;
    document.documentElement.dataset.appearance = value === "light" || value === "dark" ? value : "system";
    apply();
    window.dispatchEvent(new Event("khpos:appearance"));
  });
})();`;

