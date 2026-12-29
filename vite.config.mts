import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so the built site works from any folder, e.g. GitHub Pages.
export default defineConfig({
    base: './',
    plugins: [preact()],
});
