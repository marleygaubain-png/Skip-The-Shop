import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Interactive showroom specular light tracking on 3D enamel & chrome buttons (desktop pointers)
if (
  typeof window !== 'undefined' &&
  window.matchMedia('(pointer: fine)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches
) {
  const LIGHT_BUTTON_SELECTOR =
    '.btn-enamel-red, .btn-enamel-navy, .btn-chrome-outline, .btn-chrome-light';
  let activeBtn: HTMLElement | null = null;

  document.addEventListener(
    'pointermove',
    (event) => {
      const target =
        event.target instanceof Element
          ? (event.target.closest(LIGHT_BUTTON_SELECTOR) as HTMLElement | null)
          : null;

      if (activeBtn && activeBtn !== target) {
        activeBtn.style.removeProperty('--light-x');
        activeBtn.style.removeProperty('--light-y');
      }
      activeBtn = target;

      if (target) {
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const x = ((event.clientX - rect.left) / rect.width) * 100;
          const y = ((event.clientY - rect.top) / rect.height) * 100;
          target.style.setProperty('--light-x', `${x.toFixed(1)}%`);
          target.style.setProperty('--light-y', `${y.toFixed(1)}%`);
        }
      }
    },
    { passive: true }
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
