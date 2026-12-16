import { themeView, type ThemeMode } from '../state/app';
import { refreshPalette } from './charts/host';
import { setPageTheme } from './theme-preference';
export { readThemeMode } from './theme-preference';

export let themeMode: ThemeMode = "system";
export function applyTheme(requested: string) {
    const theme = setPageTheme(requested);
    themeMode = theme.mode;
    Object.assign(themeView, theme);
    refreshPalette();
}
