import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {installVitePreloadErrorHandler} from './chunkRecovery.ts';
import './index.css';

installVitePreloadErrorHandler();

createRoot(document.getElementById('root')!).render(<App />);
