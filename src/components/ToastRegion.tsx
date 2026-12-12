import { useAppState } from '@/src/hooks';

export function ToastRegion() {
  const { toasts } = useAppState();

  return (
    <div
      id="toast-root"
      className="toast-region toast-root"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast ${
            t.kind === 'error' ? 'is-err' : t.kind === 'ok' ? 'is-ok' : ''
          }`}
        >
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
