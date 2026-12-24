import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import App from './ui/App';
import './ui/styles.css';
import './ui/styles.css';

const queryClient = new QueryClient();
const theme = createTheme({
  palette: { primary: { main: '#0f4c5c' }, secondary: { main: '#e07a5f' }, background: { default: '#f4f7f8' } },
  shape: { borderRadius: 10 },
  typography: { fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}><CssBaseline /><App /></ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
