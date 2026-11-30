import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    host: true // Permite testar pelo celular na mesma rede Wi-Fi
  },
  build: {
    target: 'es2022',
    outDir: 'dist'
  }
});
