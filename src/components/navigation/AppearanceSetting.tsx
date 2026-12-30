"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "khpos-appearance";
const CHANGE_EVENT = "khpos:appearance";
type Appearance = "light" | "dark" | "system";
const parse = (value: string | undefined | null): Appearance =>
  value === "light" || value === "dark" ? value : "system";


function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
function getPreference(): Appearance {
  return parse(document.documentElement.dataset.appearance);
}
function choose(value: Appearance) {
  document.documentElement.dataset.appearance = value;
  document.documentElement.dataset.theme =
    value === "dark" || (value === "system" && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  try { localStorage.setItem(STORAGE_KEY, value); } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function AppearanceSetting() {
  const choice = useSyncExternalStore(subscribe, getPreference, () => "system" as Appearance);
  return (
    <label className="khpos-appearance no-print">
      <span>Appearance</span>
      <select aria-label="Appearance" value={choice} onChange={event => choose(parse(event.target.value))}>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </select>
    </label>
  );
}

// The school navigation already exposes Appearance in both desktop and More.
export function AppearanceFooter() {
  const pathname = usePathname();
  if (/^\/khpos\/[0-9a-f-]{36}(?:\/|$)/i.test(pathname)) return null;
  return <footer className="khpos-appearance-footer no-print"><AppearanceSetting /></footer>;
}
