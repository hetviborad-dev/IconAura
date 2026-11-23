
export interface ShortcutResult {
  shortcutId: string;
  appPackageName: string;
  label: string;
  success: boolean;
  message?: string;
  error?: string;
}

export type WidgetIconShape = 'circle' | 'roundedDiamond';

export interface ShortcutConfig {
  appPackageName: string;
  shortcutId: string;
  label: string;
  iconColor: string;
  backgroundColor: string;
  iconPngBase64: string;
  themeId?: string;
  labelColor?: string;
  showLabel?: boolean;
  widgetShape?: WidgetIconShape;
  isPro?: boolean;
}

export interface HomeShortcutModule {
  createShortcut(config: ShortcutConfig): Promise<ShortcutResult>;
}
