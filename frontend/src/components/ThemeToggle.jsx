// ThemeToggle.jsx: a button that switches between light and dark mode.
import { useEffect, useState } from 'react';

// Shows a button that flips the theme and remembers the choice in localStorage.
// The starting theme was already set on <html data-theme="..."> by index.html.
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');

  // Whenever the theme changes, apply it to the page and save it for next time
  useEffect(() => {
    document.documentElement.dataset.theme = theme; // the CSS reads this attribute
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Private browsing can block localStorage; the theme still works for this visit
    }
  }, [theme]);

  // Switches to the other theme
  function toggleTheme() {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }

  const next = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
    </button>
  );
}
