import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // The web build's update feed (DESIGN_V2 §1.2): a version.json deployed
      // next to the bundle lets a running page detect a newer deployment.
      name: 'killadhd:emit-version',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ version: pkg.version }),
        })
      },
    },
  ],

  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },

  // Tauri expects a fixed port and fails if it is not available.
  server: {
    port: 5173,
    strictPort: true,
  },
  // Don't clear the terminal and hide Tauri's Rust output.
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_'],
})
