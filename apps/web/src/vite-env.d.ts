/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

// Declare every VITE_ variable here, so a misspelt one does not compile.
interface ImportMetaEnv {
  readonly VITE_EDGE_BASE_URL: string | undefined;
  readonly VITE_HELP_DAILY_UNITS: string | undefined;
  readonly VITE_HELP_LOCAL_CONCURRENCY: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** onnxruntime-web's version and the byte size of each runtime file served under /ort/<version>/. */
declare const __ORT_VERSION__: string;
declare const __ORT_SIZES__: Record<string, number>;
