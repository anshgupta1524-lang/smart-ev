import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (Object.values(env).some(value => value.includes('sb_secret_'))) {
    throw new Error('Remove Supabase secret keys from VITE_ variables before starting SmartEV.');
  }
  if (mode === 'production' && (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL || '') ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY || '')
  )) throw Error('Production requires a Supabase project URL and publishable key.');
  return {
  plugins: [react(), tailwindcss()],
  build: {
    target: "esnext",
    rolldownOptions: { output: { codeSplitting: { groups: [
      {name:'supabase',test:/node_modules[\\/]@supabase/},
      {name:'react-runtime',test:/node_modules[\\/](react-dom|react-router|react-router-dom|scheduler)[\\/]/},
    ] } } }
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src')    
    }
  }
  };
});
