import { useTheme as useIIMTheme } from '../context/ThemeContext';

export function useTheme() {
  const { theme, toggleTheme } = useIIMTheme();
  return { theme, toggle: toggleTheme };
}
