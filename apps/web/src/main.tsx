import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './desktop.css';
if(window.worktrackDesktop?.isDesktop)document.documentElement.classList.add('desktop-host');
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
