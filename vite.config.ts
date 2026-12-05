import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base has to match the GitHub Pages path or the site loads blank
export default defineConfig({
  base: '/decimal64-simulator/',
  plugins: [react()],
});
