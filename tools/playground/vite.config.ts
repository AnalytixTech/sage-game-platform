import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sourceAliases } from '../build/source-aliases.mjs';

const extensions = ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js'];

// Renders the React Native SDK in a browser through react-native-web, for visual checks.
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: [{ find: /^react-native$/, replacement: 'react-native-web' }, ...sourceAliases()],
    extensions,
  },
  define: { __DEV__: 'true', global: 'globalThis', 'process.env.NODE_ENV': '"development"' },
  // The same order inside libraries: react-native-svg keeps its browser version in .web.js files.
  optimizeDeps: { rolldownOptions: { resolve: { extensions } } },
  server: { port: 5199 },
});
