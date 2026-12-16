import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/**
 * 独立博客深浅阅读主题切换岛屿（同步 data-theme 与 localStorage）
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('blog-theme');
      if (saved === 'dim') {
        document.documentElement.setAttribute('data-theme', 'dim');
        setDark(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggle = () => {
    const nextDark = !dark;
    setDark(nextDark);
    const theme = nextDark ? 'dim' : 'lofi';
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('blog-theme', theme);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle reading theme"
      className="btn btn-ghost btn-sm btn-circle"
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}
