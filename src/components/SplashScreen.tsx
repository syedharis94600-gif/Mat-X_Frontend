import { useSplashScreen } from '@/src/hooks';

export function SplashScreen() {
  const { visible, fading, dismiss } = useSplashScreen();

  if (!visible) return null;

  return (
    <div
      id="splash-screen"
      className={`splash-screen${fading ? ' is-fading' : ''}`}
      role="status"
      aria-label="Loading MAT-X"
      onClick={dismiss}
    >
      <div className="splash-inner">
        <div className="splash-title">MAT-X</div>
        <div className="splash-accent" aria-hidden="true" />
        <p className="splash-tagline">
          AI-Assisted Materials State Reconstruction and Active Investigation Engine
        </p>
        <div className="splash-bar-track" aria-hidden="true">
          <div className="splash-bar-fill" />
        </div>
        <p className="splash-status">Initializing workspace...</p>
      </div>
    </div>
  );
}
