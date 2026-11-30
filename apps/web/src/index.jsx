import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import App from './App';
import { theme } from './theme/theme';
import './theme/night.css';

// Supabase falls back to the project's Site URL root when a redirect isn't on
// its allowlist, and the sign-in session then lands on "/" in the URL
// fragment, where nothing reads it, so the athlete sees a dead link. Route
// any such fragment to the page that completes sign-in, wherever it landed.
if (
  window.location.pathname !== '/auth/email' &&
  /(?:^|&)(?:access_token|error_description)=/.test(window.location.hash.slice(1))
) {
  window.history.replaceState(null, '', `/auth/email${window.location.hash}`);
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
); 