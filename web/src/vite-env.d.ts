/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "dev": hiện các phần JUST FOR DEMO. */
  readonly VITE_APP_ENV?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
