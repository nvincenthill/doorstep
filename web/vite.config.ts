import { defineConfig } from 'vitest/config'

// A relative base lets the same build work at a GitHub Pages project path.
export default defineConfig({
  base: './',
  // MapLibre alone is about 1 MB minified, and the app has no other route to split off.
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
})
