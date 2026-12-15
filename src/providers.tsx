import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { App } from './App';
import { PublicScrollRestoration } from './components/routing/PublicScrollRestoration';

export function Providers() {
  return (
    <BrowserRouter>
      <PublicScrollRestoration />
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <ErrorBoundary fallbackTitle="שגיאה באפליקציה">
              <App />
            </ErrorBoundary>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
