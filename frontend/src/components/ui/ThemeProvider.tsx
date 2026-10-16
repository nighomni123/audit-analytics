import { createContext, useContext, type ReactNode } from "react";
import { theme } from "../../lib/design/tokens";

const ThemeCtx = createContext<typeof theme>(theme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeCtx.Provider value={theme}>
      <div style={{
        color: theme.colors.ink,
        background: theme.colors.canvas,
        fontFamily: theme.typography.fontFamily,
        fontSize: theme.typography.sizeBase,
        lineHeight: theme.typography.lineHeight,
        minHeight: "100vh",
      }}>
        {children}
      </div>
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);
