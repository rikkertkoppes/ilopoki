import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
export default defineConfig([...nextVitals,...nextTs,globalIgnores(['.next/**','next-env.d.ts','coverage/**']),{files:['src/components/**/*.{ts,tsx}','src/hooks/**/*.{ts,tsx}'],rules:{'no-restricted-imports':['error',{patterns:[{group:['@/engine/**','../engine/**','../../engine/**'],message:'Use the typed engine facade (hooks only); components use hooks.'}]}]}]);
