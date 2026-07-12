import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  // Tauri expects a fixed port and fails if it is not available.
  server: {
    port: 5173,
    strictPort: true,
  },
  // Don't clear the terminal and hide Tauri's Rust output.
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_'],
})
