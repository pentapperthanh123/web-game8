// Repo-relative paths (this folder is apps/nail-spa/scripts/modelkit).
import { fileURLToPath } from 'node:url';

export const APP_ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/');
export const MODELS_DIR = `${APP_ROOT}client/public/assets/models`;
