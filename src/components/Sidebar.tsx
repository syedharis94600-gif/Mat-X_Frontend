import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppState } from '@/src/hooks';
import type { AppRouteKey } from '@/src/types';

interface NavGroup {
  label: string;
  items: Array<{
    key: AppRouteKey;
    label: string;
    icon: ReactNode;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'WORKSPACE',
    items: [
      {
        key: 'overview',
        label: 'Overview',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="5" height="5" rx="1" />
            <rect x="9" y="2" width="5" height="5" rx="1" />
            <rect x="2" y="9" width="5" height="5" rx="1" />
            <rect x="9" y="9" width="5" height="5" rx="1" />
          </svg>
        ),
      },
      {
        key: 'materials',
        label: 'Materials',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M8 1.5L14 5v6l-6 3.5L2 11V5l6-3.5z" />
            <path d="M2 5l6 3.5L14 5M8 8.5v6" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'ENGINEERING',
    items: [
      {
        key: 'predictions',
        label: 'Predictions',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 13L6 8l3 2.5L14 3" />
            <circle cx="14" cy="3" r="1.2" fill="currentColor" />
          </svg>
        ),
      },
      {
        key: 'material-state',
        label: 'Material State',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5.5" />
            <path d="M8 4.5V8l2.5 1.5" />
          </svg>
        ),
      },
      {
        key: 'microstructure',
        label: 'Microstructure',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 3h12v10H2z" />
            <path d="M2 8h5l2-5m-2 5l2.5 5M14 7.5H9" />
          </svg>
        ),
      },
      {
        key: 'process-history',
        label: 'Process History',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M3 4h10M3 8h7M3 12h10" />
          </svg>
        ),
      },
      {
        key: 'fatigue-damage',
        label: 'Fatigue and Damage',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 12c3-7 6-7 12-8" />
            <path d="M2 3v10h12" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'RESEARCH',
    items: [
      {
        key: 'investigations',
        label: 'Investigations',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
        ),
      },
      {
        key: 'evidence',
        label: 'Evidence',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M3.5 2h6l3 3v9h-9V2z" />
            <path d="M9.5 2v3h3M5.5 8h5M5.5 10.5h3.5" />
          </svg>
        ),
      },
      {
        key: 'datasets',
        label: 'Datasets',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <ellipse cx="8" cy="4" rx="5.5" ry="2" />
            <path d="M2.5 4v4c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2V4M2.5 8v4c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2V8" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'OUTPUTS',
    items: [
      {
        key: 'reports',
        label: 'Engineering Reports',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M3 2h10v12H3V2z" />
            <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      {
        key: 'settings',
        label: 'Settings',
        icon: (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="2.2" />
            <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1" />
          </svg>
        ),
      },
    ],
  },
];

export interface SidebarProps {
  activeRoute: AppRouteKey;
  mobileOpen: boolean;
  onNavigate: (route: AppRouteKey) => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeRoute,
  mobileOpen,
  onNavigate,
  onCloseMobile,
}: SidebarProps) {
  const { settings, datasetStatus } = useAppState();
  const asideRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [isDrawerViewport, setIsDrawerViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsDrawerViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!isDrawerViewport || !mobileOpen) return;
    const timer = window.setTimeout(() => {
      const aside = asideRef.current;
      if (!aside) return;
      const activeBtn = aside.querySelector<HTMLElement>('.nav-btn[aria-current="page"]');
      (activeBtn || closeBtnRef.current)?.focus();
    }, 20);

    const handleTrapKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !asideRef.current) return;
      const focusables = Array.from(
        asideRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTrapKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleTrapKeyDown);
    };
  }, [isDrawerViewport, mobileOpen]);

  const isPendingRoute = (key: AppRouteKey): boolean => {
    if (key === 'microstructure') return datasetStatus.microstructure === 'pending';
    if (key === 'fatigue-damage') return datasetStatus.fatigue === 'pending';
    return false;
  };

  const isHiddenDrawer = isDrawerViewport && !mobileOpen;

  return (
    <>
      <div
        className={`sidebar-backdrop${mobileOpen ? ' is-open' : ''}`}
        aria-hidden="true"
        onClick={onCloseMobile}
      />
      <aside
        ref={asideRef}
        id="sidebar"
        className={`sidebar${mobileOpen ? ' is-open' : ''}`}
        aria-label="Primary Navigation"
        role={isDrawerViewport && mobileOpen ? 'dialog' : undefined}
        aria-modal={isDrawerViewport && mobileOpen ? true : undefined}
        aria-hidden={isHiddenDrawer ? true : undefined}
      >
        <div className="sidebar-brand">
          <a
            href="#overview"
            className="brand-mark"
            tabIndex={isHiddenDrawer ? -1 : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('overview');
            }}
          >
            <span className="brand-glyph" aria-hidden="true">
              MX
            </span>
            <div>
              <div className="brand-title">MAT-X</div>
              <div className="brand-sub">Materials Engineering</div>
            </div>
          </a>
          <button
            ref={closeBtnRef}
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            tabIndex={isHiddenDrawer ? -1 : undefined}
            onClick={onCloseMobile}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="MAT-X Sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              <ul className="nav-list">
                {group.items.map((item) => {
                  const isCurrent = activeRoute === item.key;
                  const pending = isPendingRoute(item.key);
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        className="nav-btn"
                        aria-current={isCurrent ? 'page' : undefined}
                        tabIndex={isHiddenDrawer ? -1 : undefined}
                        onClick={() => onNavigate(item.key)}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                        {pending ? (
                          <span className="nav-pending-badge">
                            Dataset pending
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div>API Target</div>
          <div className="sidebar-footer-host">
            {settings.baseUrl || 'Relative (/api/v1)'}
          </div>
        </div>
      </aside>
    </>
  );
}
