import { useEffect, useState } from "react";
import {
  getInitialTheme,
  subscribeThemeChange,
  toggleTheme,
} from "../theme-toggle";

function ThemeToggle({ className = "", id }) {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    return subscribeThemeChange((nextTheme) => {
      setTheme(nextTheme);
    });
  }, []);

  const handleToggle = () => {
    const next = toggleTheme();
    setTheme(next);
  };

  return (
    <button
      id={id}
      type="button"
      onClick={handleToggle}
      className={`theme-toggle ${className}`.trim()}
      aria-label="Switch between dark and light theme"
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      <span className="icon-moon" aria-hidden="true">
        🌙
      </span>
      <span className="icon-sun" aria-hidden="true">
        ☀️
      </span>
    </button>
  );
}

export default ThemeToggle;
