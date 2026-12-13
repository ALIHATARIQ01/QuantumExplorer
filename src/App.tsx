import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ProgressSidebar, Search, ShortcutsDialog } from './components';
import { LESSON_COMPONENTS, LESSONS, lessonById } from './lessons';
import { ProgressProvider, useProgress } from './lib/progress';
import { type Route, useHashRoute } from './lib/router';
import { Landing } from './pages/Landing';
import { NotFound } from './pages/NotFound';
import { Cheatsheet } from './pages/Cheatsheet';
import { SettingsProvider, useSettings } from './lib/settings';

// Secondary pages are code-split like the lessons.
const Playground = lazy(() => import('./pages/Playground').then((m) => ({ default: m.Playground })));
const ProgressPage = lazy(() => import('./pages/ProgressPage').then((m) => ({ default: m.ProgressPage })));
const Glossary = lazy(() => import('./pages/Glossary').then((m) => ({ default: m.Glossary })));

const SITE = 'Quantum Explorer';

export function pageTitle(route: Route): string {
  if (route.name === 'home') return `${SITE}: learn quantum computing interactively`;
  if (route.name === 'cheatsheet') return `Gate cheatsheet · ${SITE}`;
  if (route.name === 'playground') return `Playground · ${SITE}`;
  if (route.name === 'progress') return `Progress · ${SITE}`;
  if (route.name === 'glossary') return `Glossary · ${SITE}`;
  if (route.name === 'lesson') return `${route.id}. ${lessonById(route.id)?.title ?? 'Lesson'} · ${SITE}`;
  return `Page not found · ${SITE}`;
}

const routeKey = (r: Route) => (r.name === 'lesson' ? `lesson-${r.id}` : r.name);

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="27" fill="#faf6ef" stroke="#2b2620" strokeWidth="4" />
      <ellipse cx="32" cy="32" rx="27" ry="9" fill="none" stroke="#2b2620" strokeWidth="2.5" strokeDasharray="4 4" />
      <line x1="32" y1="32" x2="46" y2="14" stroke="#4f8a2b" strokeWidth="5" strokeLinecap="round" />
      <circle cx="46" cy="14" r="6" fill="#8fc35c" stroke="#2b2620" strokeWidth="2.5" />
    </svg>
  );
}

function Shell() {
  const route = useHashRoute(LESSONS.length);
  const { completed } = useProgress();
  const { resolvedTheme, toggleTheme, motion: motionChoice, setMotion, reducedMotion } = useSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const currentId = route.name === 'lesson' ? route.id : undefined;
  const resumeId = (LESSONS.find((l) => !completed.has(l.id)) ?? LESSONS[0]).id;

  // Page title and scroll position follow the route.
  useEffect(() => {
    document.title = pageTitle(route);
    if (route.name !== 'glossary' || !route.focus) window.scrollTo({ top: 0 });
    setMenuOpen(false);
  }, [route]);

  // Global shortcuts: ? help, T theme, [ ] previous/next lesson, G then P playground.
  useEffect(() => {
    let lastG = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((o) => !o);
      } else if (e.key === 't' || e.key === 'T') {
        toggleTheme();
      } else if ((e.key === '[' || e.key === ']') && route.name === 'lesson') {
        const id = route.id + (e.key === ']' ? 1 : -1);
        if (id >= 1 && id <= LESSONS.length) window.location.hash = `/lesson/${id}`;
      } else if (e.key === 'g' || e.key === 'G') {
        lastG = Date.now();
      } else if ((e.key === 'p' || e.key === 'P') && Date.now() - lastG < 1200) {
        window.location.hash = '/playground';
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, toggleTheme]);

  // Close the mobile drawer with Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const Lesson = currentId ? LESSON_COMPONENTS[currentId] : null;
  const showSidebar = route.name === 'lesson';
  const fullHeight = showSidebar || route.name === 'playground';
  const tabs = [
    { href: `#/lesson/${currentId ?? resumeId}`, label: 'Learn', icon: '▤', active: route.name === 'lesson' },
    { href: '#/', label: 'Course map', icon: '◫', active: route.name === 'home' },
    { href: '#/playground', label: 'Playground', icon: '⎍', active: route.name === 'playground' },
    { href: '#/progress', label: 'Progress', icon: '★', active: route.name === 'progress' },
    { href: '#/glossary', label: 'Glossary', icon: 'Aa', active: route.name === 'glossary' },
    { href: '#/cheatsheet', label: 'Cheatsheet', icon: '▦', active: route.name === 'cheatsheet' },
  ];

  return (
    <div className={fullHeight ? 'flex h-[100dvh] flex-col overflow-hidden' : 'min-h-screen'}>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-paper focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex-none border-b border-line bg-sand/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1500px] items-center gap-3 px-3 sm:px-5">
          {showSidebar && (
            <button
              type="button"
              className="rounded-lg p-1.5 text-ink hover:bg-ink/5 lg:hidden"
              aria-label="Open lesson list"
              aria-expanded={menuOpen}
              aria-controls="mobile-lessons"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
          <a href="#/" className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
            <Logo />
            <span className="hidden sm:inline">Quantum Explorer</span>
          </a>
          <nav className="mx-auto flex items-center gap-1 overflow-x-auto text-[12.5px]" aria-label="Main">
            {tabs.map((t) => (
              <a
                key={t.label}
                href={t.href}
                aria-current={t.active ? 'page' : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border-[1.5px] px-3 py-1 ${t.active ? 'border-leaf-800 bg-leaf-200 font-semibold text-leaf-800' : 'border-transparent text-stone-600 hover:text-ink'}`}
              >
                <span aria-hidden="true">{t.icon}</span>
                <span className={t.active ? '' : 'hidden sm:inline'}>{t.label}</span>
              </a>
            ))}
          </nav>
          <Search />
          <button
            type="button"
            className="rounded-lg border-[1.5px] border-line px-2 py-1 text-[13px] text-ink hover:border-ink"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title="Theme (T)"
          >
            {resolvedTheme === 'dark' ? '☀' : '☾'}
          </button>
          <button
            type="button"
            className={`hidden rounded-lg border-[1.5px] px-2 py-1 text-[11px] font-semibold sm:block ${reducedMotion ? 'border-ink bg-leaf-100 text-leaf-800' : 'border-line text-stone-600 hover:border-ink'}`}
            onClick={() => setMotion(motionChoice === 'reduce' ? 'full' : motionChoice === 'full' ? 'system' : 'reduce')}
            aria-label={`Motion: ${motionChoice === 'system' ? `follows system (${reducedMotion ? 'reduced' : 'full'})` : motionChoice}. Click to change.`}
            title="Animation: reduce / full / system"
          >
            {motionChoice === 'reduce' ? 'Motion off' : motionChoice === 'full' ? 'Motion on' : 'Motion auto'}
          </button>
          <button type="button" className="hidden rounded-lg border-[1.5px] border-line px-2 py-1 text-[12px] font-bold text-ink hover:border-ink md:block" onClick={() => setHelpOpen(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
            ?
          </button>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && showSidebar && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-ink/30 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuOpen(false)} />
            <motion.aside
              id="mobile-lessons"
              className="fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto bg-sand p-4 shadow-xl lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'tween', duration: 0.2 }}
            >
              <ProgressSidebar currentId={currentId} onNavigate={() => setMenuOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={`mx-auto flex w-full max-w-[1500px] gap-5 px-3 sm:px-5 ${fullHeight ? 'min-h-0 flex-1 py-3' : 'py-5'}`}>
        {showSidebar && (
          <aside className="hidden h-full w-56 flex-none overflow-y-auto lg:block">
            <ProgressSidebar currentId={currentId} />
          </aside>
        )}
        <main id="main" tabIndex={-1} className={`min-w-0 flex-1 outline-none ${fullHeight ? 'h-full min-h-0' : ''}`}>
          <AnimatePresence mode="wait">
            <motion.div key={routeKey(route)} className={fullHeight ? 'h-full min-h-0' : undefined} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
              {route.name === 'home' && <Landing />}
              {route.name === 'cheatsheet' && <Cheatsheet />}
              <Suspense fallback={<p className="py-20 text-center text-stone-500">Loading…</p>}>
                {route.name === 'playground' && <Playground query={route.query} />}
                {route.name === 'progress' && <ProgressPage />}
                {route.name === 'glossary' && <Glossary focus={route.focus} />}
              </Suspense>
              {route.name === 'notFound' && <NotFound path={route.path} />}
              {Lesson && (
                <Suspense fallback={<p className="py-20 text-center text-stone-500">Loading lesson…</p>}>
                  <Lesson />
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {helpOpen && <ShortcutsDialog onClose={() => setHelpOpen(false)} />}
      {!fullHeight && <footer className="border-t border-line py-5 text-center text-[11px] text-stone-500">
        Quantum Explorer · every visual is computed by a hand-written quantum simulator in your browser.
      </footer>}
    </div>
  );
}

export function App() {
  return (
    <SettingsProvider>
      <ProgressProvider>
        <Shell />
      </ProgressProvider>
    </SettingsProvider>
  );
}
