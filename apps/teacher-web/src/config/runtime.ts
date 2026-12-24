import type { AppConfig } from './environment';

export const appConfig: AppConfig = __APP_CONFIG__;

// Static builds also disable dev helpers at build time.
export const showDevTools = import.meta.env.DEV && import.meta.env.VITE_SHOW_DEV_TOOLS === 'true';
