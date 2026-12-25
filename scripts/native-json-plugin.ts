import type { Plugin } from 'vite';

/**
 * Tests load about 47 MB of game data. Vite turns each JSON file into a
 * JavaScript module on every run, which costs more time and memory than the
 * tests. This plugin lets Node.js parse the files directly.
 */
export function nativeJsonPlugin(): Plugin {
  return {
    name: 'native-json',
    enforce: 'pre',
    load(id) {
      if (!/\/data\/.*\.json$/.test(id)) return null;
      return {
        code: `export default JSON.parse(process.getBuiltinModule('node:fs').readFileSync(${JSON.stringify(id)}, 'utf8'));`,
        moduleType: 'js',
        map: null,
      };
    },
  };
}
