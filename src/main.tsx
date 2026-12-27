import '@fontsource-variable/figtree';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { fitToKeyboard } from './fitToKeyboard';
import './global.css';
import { openOffline } from './offline/openOffline';

fitToKeyboard();
openOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
