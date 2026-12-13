import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'cheatsheet' }
  | { name: 'lesson'; id: number }
  | { name: 'playground'; query: string }
  | { name: 'progress' }
  | { name: 'glossary'; focus?: string }
  | { name: 'notFound'; path: string };

/** Parse a location hash such as "#/lesson/3" into a route. */
export function parseHash(hash: string, lessonCount: number): Route {
  const full = hash.replace(/^#/, '') || '/';
  const q = full.indexOf('?');
  const path = q >= 0 ? full.slice(0, q) : full;
  const query = q >= 0 ? full.slice(q + 1) : '';
  if (path === '/' || path === '') return { name: 'home' };
  const page = path.replace(/\/$/, '');
  if (page === '/cheatsheet') return { name: 'cheatsheet' };
  if (page === '/playground') return { name: 'playground', query };
  if (page === '/progress') return { name: 'progress' };
  const g = /^\/glossary(?:#([\w-]+))?$/.exec(page);
  if (g) return g[1] ? { name: 'glossary', focus: g[1] } : { name: 'glossary' };
  const m = /^\/lesson\/(\d+)\/?$/.exec(path);
  if (m) {
    const id = Number(m[1]);
    if (id >= 1 && id <= lessonCount) return { name: 'lesson', id };
  }
  return { name: 'notFound', path: full };
}

export const lessonHref = (id: number): string => `#/lesson/${id}`;

/** Subscribe to hash changes. Hash routing works on any static host without rewrites. */
export function useHashRoute(lessonCount: number): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash, lessonCount));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash, lessonCount));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, [lessonCount]);
  return route;
}
