import {createRoot} from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import { AppLanguageProvider } from './utils/i18n.tsx';
import './index.css';

function mountGoalTrack() {
  let rootEl = document.getElementById('root');
  if (!rootEl && document.body) {
    rootEl = document.createElement('div');
    rootEl.id = 'root';
    document.body.appendChild(rootEl);
  }
  if (!rootEl) return;
  try {
    createRoot(rootEl).render(
      <AppLanguageProvider>
        <App />
      </AppLanguageProvider>
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    rootEl.innerHTML =
      '<div style="padding:24px;font-family:sans-serif;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:12px;margin:24px;"><strong>Không thể khởi chạy GoalTrack:</strong> ' +
      msg.replace(/</g, '&lt;') +
      '</div>';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountGoalTrack, { once: true });
} else {
  mountGoalTrack();
}
