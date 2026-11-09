"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [currentTheme, setCurrentTheme] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    const docDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
    const active = resolvedTheme || theme || (docDark ? "dark" : "light");
    setCurrentTheme(active === "dark" ? "dark" : "light");
  }, [resolvedTheme, theme]);

  const isDark =
    mounted &&
    (currentTheme === "dark" ||
      resolvedTheme === "dark" ||
      theme === "dark" ||
      (typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark")));

  const handleToggle = () => {
    const nextTheme = isDark ? "light" : "dark";
    setCurrentTheme(nextTheme);
    setTheme(nextTheme);
    if (typeof document !== "undefined") {
      if (nextTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem("theme", nextTheme);
      } catch {}
    }
  };

  if (!mounted) {
    return (
      <div className={`size-8 rounded-full border border-black/10 dark:border-white/10 opacity-30 ${className}`} />
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={`size-8 flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer ${className}`}
      aria-label={isDark ? "స్విచ్ టు లైట్ మోడ్ (Light mode)" : "స్విచ్ టు డార్క్ మోడ్ (Dark mode)"}
      title={isDark ? "లైట్ మోడ్ (Light mode)" : "డార్క్ మోడ్ (Dark mode)"}
    >
      {isDark ? (
        <Sun className="size-4 text-amber-400 stroke-[2.2]" />
      ) : (
        <Moon className="size-4 text-slate-700 dark:text-slate-300 stroke-[2.2]" />
      )}
    </button>
  );
}

