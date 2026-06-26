import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // JAAS_APP_ID is public (it is part of every meeting URL). Load only this
  // value from the backend environment so local-data mode can still create
  // complete rooms when the API process is temporarily unavailable.
  const backendEnv = loadEnv(mode, '../backend', 'JAAS_APP_ID')

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_JAAS_APP_ID': JSON.stringify(backendEnv.JAAS_APP_ID || ''),
    },
    server: {
      proxy: {
        '/api': 'http://localhost:5000',
        '/health': 'http://localhost:5000',
        '/students': 'http://localhost:5000',
        '/classes': 'http://localhost:5000',
        '/assignments': 'http://localhost:5000',
        '/attendance': 'http://localhost:5000',
      },
    },
  }
})
