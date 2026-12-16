/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public API base path. Never put secrets in VITE_* variables: they are bundled into the browser build. */
  readonly VITE_API_BASE_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
