// Articulated by Ayan Bhatia

import { createRoot } from 'react-dom/client';
import { App } from './App';
import './popup.css';

if (new URLSearchParams(location.search).get('mode') === 'panel') {
  document.body.dataset.mode = 'panel';
}

createRoot(document.getElementById('root')!).render(<App />);
