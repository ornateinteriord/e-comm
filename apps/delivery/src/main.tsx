import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { reloadOnceForChunkError } from './utils/lazyWithRetry';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnceForChunkError();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
