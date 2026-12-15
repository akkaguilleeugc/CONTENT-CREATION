import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/ui.css';
import './styles/pages.css';
import './styles/kroo.css';
import './styles/island.css';
import './styles/kroopy.css';
import './styles/pc.css';
import './styles/v14.css';
import './styles/v15.css';
import './styles/music.css';
import './styles/dayplan.css';
import './styles/routines.css';
import './styles/motion.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
