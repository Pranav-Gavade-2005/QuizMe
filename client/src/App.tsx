import { useEffect, useState } from 'react';
import { env } from './config/env';

type HealthResponse = {
  status: string;
  service: string;
  timestamp: string;
  uptimeSec: number;
};

type HealthState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: HealthResponse }
  | { kind: 'error'; message: string };

export function App() {
  const [health, setHealth] = useState<HealthState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as HealthResponse;
      })
      .then((data) => setHealth({ kind: 'ok', data }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message = err instanceof Error ? err.message : 'Unable to reach API';
        setHealth({ kind: 'error', message });
      });

    return () => controller.abort();
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 640, margin: '3rem auto', padding: '0 1rem' }}>
      <h1>QuizMe</h1>
      <p>Scaffold is running. API target: <code>{env.VITE_API_URL}</code></p>
      <section aria-live="polite">
        <h2>API Health</h2>
        {health.kind === 'loading' && <p>Checking /api/health...</p>}
        {health.kind === 'ok' && (
          <p>
            Status: <strong>{health.data.status}</strong> ({health.data.service}, uptime{' '}
            {health.data.uptimeSec}s)
          </p>
        )}
        {health.kind === 'error' && (
          <p>Could not reach API: {health.message}</p>
        )}
      </section>
    </main>
  );
}
