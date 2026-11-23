/**
 * The installer's own name and folders. Change the name here (and in electron-builder.yml and
 * package.json "productName"); the data folder name is kept stable across renames.
 */
export const PRODUCT = {
  name: 'App Installer',
  /** %LOCALAPPDATA%\<dataFolder> */
  dataFolder: 'AppInstaller',
  /** Single-app layout from before the catalog, migrated on first start. */
  legacyDataFolder: 'RemoteCockpit',
} as const;
