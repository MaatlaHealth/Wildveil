import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../state/session';
import { cx, Wordmark } from './ui';

const NAV = [
  { to: '/capture', label: 'Field Capture' },
  { to: '/intelligence', label: 'Intelligence' },
  { to: '/evidence', label: 'Evidence Explorer' },
  { to: '/system', label: 'How it works' },
];

export function Layout() {
  const { pathname } = useLocation();
  const { configured } = useSession();
  const [open, setOpen] = useState(false);
  const onLanding = pathname === '/';

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-ivory-50 focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className={cx('sticky top-0 z-40 border-b backdrop-blur-md', onLanding ? 'border-ivory-50/10 bg-forest-900/90' : 'border-ink/10 bg-ivory-100/90')}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="WILDVEIL home">
            <Wordmark light={onLanding} />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx(
                    'rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                    onLanding
                      ? 'text-ivory-50/75 hover:text-ivory-50'
                      : isActive
                        ? 'bg-forest-900 text-ivory-50'
                        : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <span
              className={cx('hidden items-center gap-2 text-xs font-medium lg:inline-flex', onLanding ? 'text-ivory-50/70' : 'text-ink-mute')}
              title={configured ? 'Firebase project configured' : 'No Firebase project configured. Submissions stay in this browser.'}
            >
              <span className={cx('h-1.5 w-1.5 rounded-full', configured ? 'bg-sage-400' : 'bg-ochre-500')} />
              {configured ? 'Firebase connected' : 'Local mode'}
            </span>
            <button
              type="button"
              className={cx('inline-flex h-11 w-11 items-center justify-center rounded-full md:hidden', onLanding ? 'text-ivory-50' : 'text-ink')}
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-label={open ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" className={cx('border-t px-5 py-3 md:hidden', onLanding ? 'border-ivory-50/10 bg-forest-900' : 'border-ink/10 bg-ivory-100')} aria-label="Mobile">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx('block rounded-lg px-3 py-3 text-[15px] font-medium', onLanding ? 'text-ivory-50' : isActive ? 'bg-forest-900 text-ivory-50' : 'text-ink')
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-ivory-50/10 bg-forest-950 text-ivory-50/70">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Wordmark light />
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              Protect what you discover. Reveal only what conservation needs. Built for #BuildHybridAI 2026 with Firebase AI Logic hybrid inference.
            </p>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3 text-ivory-50/50">Product</p>
            <ul className="space-y-2">
              {NAV.map((n) => (
                <li key={n.to}>
                  <Link to={n.to} className="hover:text-ivory-50">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-sm leading-relaxed">
            <p className="eyebrow mb-3 text-ivory-50/50">Plainly stated</p>
            <p>
              WILDVEIL complements existing biodiversity platforms. AI species suggestions need human confirmation, and generalising a location reduces
              disclosure risk without eliminating it.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
