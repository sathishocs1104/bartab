import { SiteProvider } from './components/SiteContext.jsx';
import './lib/pwa.js';
import ViewportLayout from './components/ViewportLayout.jsx';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './components/ThemeContext.jsx';
import App from './App.jsx';
import { LangProvider } from './lib/i18n.jsx';
import '@fontsource-variable/inter';
import '@fontsource-variable/sora';
import '@fontsource-variable/noto-sans-tamil';
import './index.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <ThemeProvider><LangProvider>
      <ViewportLayout /><SiteProvider><App /></SiteProvider>
    </LangProvider></ThemeProvider>
  </BrowserRouter>,
);
