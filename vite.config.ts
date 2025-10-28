import { defineConfig } from 'vite';

export default defineConfig({
    base: '/Herdsman-threeJS-game/',
    root: '.',
    build: {
        outDir: 'dist',
    },
    server: { open: true },
});
