import {defineConfig} from 'vite';
import preact from '@preact/preset-vite';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, 'web');

// Multi-page build: homepage, sign-in, trader app and admin app.
export default defineConfig({
  root,
  publicDir: resolve(root, 'public'),
  envDir: import.meta.dirname,
  plugins: [preact()],
  build: {
    outDir: resolve(import.meta.dirname, 'build'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        home: resolve(root, 'index.html'),
        signin: resolve(root, 'signin/index.html'),
        app: resolve(root, 'app/index.html'),
        admin: resolve(root, 'admin/index.html')
      }
    }
  },
  server: {port: 5173}
});
