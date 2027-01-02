// Mod package format (see MODDING.md)
export interface ModSetting {
  key: string; type: 'toggle' | 'select' | 'range' | 'text' | 'file';
  label: string; label_de?: string; default?: any;
  options?: { value: any; label: string; label_de?: string }[];
  /** only shown when the other settings named here have these values, e.g. { "style": "crt" } */
  when?: Record<string, any>;
  min?: number; max?: number; step?: number; accept?: string;
}
export interface ModManifest {
  id: string; name: string; version?: string; author?: string; description?: string;
  name_de?: string; description_de?: string;
  category?: 'Graphics' | 'Interface' | 'Gameplay' | 'Audio' | 'Fixes' | 'Content' | string;
  languages?: ('en' | 'de')[];          // restrict to game versions (default: both)
  settings?: ModSetting[];
  script?: string;                       // runs inside the emulator (worker) with the mod API
  ui?: string;                           // runs in the UI thread (input / overlay helpers)
  /** a helper for other mods: not listed, and only loaded when a mod that is on names it in "requires" */
  hidden?: boolean;
  requires?: string[];
  /** switched in the launcher's Settings (screen filter, film colours, bug fixes), not listed with the mods */
  setting?: boolean;
  shader?: string;                       // GLSL screen filter: vec4 filter(sampler2D tex, vec2 uv, vec2 texSize, vec2 outSize); {key} picks the file by a setting
  soundfont?: string;                    // .sf2/.sf3 used for MIDI music
  priority?: number;                     // load order (higher = later = wins)
  recommended?: boolean; experimental?: boolean;
  conflicts?: string[];
  /** large extra parts the player downloads from the mod's card; the script reads them with api.pack(id) */
  downloads?: ModDownload[];
  files?: string[];                      // filled in by the loader: every file in the package
}
export interface ModDownload {
  id: string; label: string; label_de?: string;
  url: string;                           // a .zip; its address must allow downloads from web pages (CORS)
  size: number;                          // bytes, shown before the download
  lang?: string | string[];              // only for these game versions: en, de, dx (the German extended edition)
  when?: Record<string, any>;            // needed while the settings have these values (a list = any of them)
}
/** one file of a downloaded part at a time */
export interface ModPack { list(): string[]; has(path: string): boolean; read(path: string): Uint8Array | null; }
export interface ActiveMod {
  manifest: ModManifest;
  files: { path: string; data: Uint8Array }[]; // package files (relative, '/' separated)
  settings: Record<string, any>;
  packs?: Record<string, ModPack>;              // downloaded parts (see ModManifest.downloads)
}
