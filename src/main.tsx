import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { clearSavedLoginSecret } from './lib/clearSavedLoginSecret';
import { installHebrewFormValidity } from './lib/hebrewFormValidity';
import { registerServiceWorker } from './lib/registerServiceWorker';
import { Providers } from './providers';
import { detachPublicStaticShell } from './lib/mountPublicStaticShell';

registerServiceWorker();
clearSavedLoginSecret();
installHebrewFormValidity();
detachPublicStaticShell();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
);
