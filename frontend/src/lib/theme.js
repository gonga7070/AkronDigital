import { useEffect } from "react";

export function useMenuTheme(theme) {
  useEffect(() => {
    document.body.classList.toggle("menu-dark", theme === "dark");
    return () => {
      document.body.classList.remove("menu-dark");
    };
  }, [theme]);
}
