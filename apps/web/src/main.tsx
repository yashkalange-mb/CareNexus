import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ThemeProvider } from '@/app/providers/theme-provider';
import { router } from '@/app/router/router';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import './index.css';

// Floating test helper (form prefill with yopmail.com addresses). Development only, unless explicitly enabled for a
// demo build with VITE_ENABLE_DEV_HELPER=true; loaded as its own chunk so it never weighs on the app.
const AssistiveHelper =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_HELPER === 'true'
    ? lazy(() => import('@/components/dev-helper/assistive-helper').then((m) => ({ default: m.AssistiveHelper })))
    : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster position="top-right" />
        {AssistiveHelper && (
          <Suspense fallback={null}>
            <AssistiveHelper />
          </Suspense>
        )}
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
