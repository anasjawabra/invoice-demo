import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { I18nProvider } from './context/I18nContext';
import { AuthProvider } from './context/AuthContext';
import { RevenueProvider } from './context/RevenueContext';
import { SourceRecordsProvider } from './context/SourceRecordsContext';
import { ThemeProvider } from './context/ThemeContext';
// Self-hosted language-specific IBM Plex families.
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './styles/variables.css';
import './styles/global.css';
import './styles/ai-process.css';
import './styles/revenue.css';
import './styles/insights.css';
import './styles/record.css';
import './styles/furas.css';
import './styles/controls.css';
import './styles/list-system.css';
import './styles/dga-components.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <SourceRecordsProvider>
              <RevenueProvider>
                <App />
              </RevenueProvider>
            </SourceRecordsProvider>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
