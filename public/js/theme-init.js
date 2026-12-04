(() => {
  const root = document.documentElement;
  const query = matchMedia("(prefers-color-scheme: dark)");
  const chrome = { light: "#f4f2ee", dark: "#121214" };

  const system = () => (query.matches ? "dark" : "light");

  const stored = () => {
    try {
      const value = localStorage.getItem("theme");
      return value === "light" || value === "dark" ? value : null;
    } catch {
      return null;
    }
  };

  const apply = (theme) => {
    root.setAttribute("data-theme", theme);
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute("content", chrome[theme]);
    }
  };

  apply(stored() ?? system());

  window.mlzTheme = { apply, query, stored, system };
})();
