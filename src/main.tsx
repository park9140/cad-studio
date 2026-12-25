import React from 'react';
import ReactDOM from 'react-dom/client';
import '@cad-studio/studio-ui/styles.css';
import { HubApp } from './HubApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HubApp />
  </React.StrictMode>
);
