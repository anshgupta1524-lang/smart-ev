import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import Workshop from './workshop/Workshop';
import './index.css';

document.documentElement.classList.remove('dark');
document.documentElement.style.colorScheme='light';

createRoot(document.getElementById('root')).render(
  <TooltipProvider><BrowserRouter>
    <ErrorBoundary><Workshop/></ErrorBoundary>
  </BrowserRouter></TooltipProvider>
);
