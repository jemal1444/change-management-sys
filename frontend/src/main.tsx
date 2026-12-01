import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initializeAuth } from './auth';
import './styles.css';

async function start() {
  await initializeAuth();
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

start().catch(() => {
  document.getElementById('root')!.innerHTML =
    '<main style="padding:2rem;font-family:sans-serif;color:#e2e8f0;background:#080d16">BITSCOM initialization failed. Contact the platform administrator.</main>';
});
