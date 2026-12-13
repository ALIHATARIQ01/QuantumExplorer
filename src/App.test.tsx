import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { App, pageTitle } from './App';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('App shell', () => {
  it('renders the landing page with all lessons', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Learn quantum computing/);
    expect(screen.getAllByRole('link', { name: /The Qubit/ }).length).toBeGreaterThan(0);
    expect(document.title).toMatch(/Quantum Explorer/);
  });

  it('shows the 404 page for unknown routes', async () => {
    window.location.hash = '#/does-not-exist';
    render(<App />);
    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(document.title).toBe('Page not found · Quantum Explorer');
  });

  it('routes to a lesson on hash change', async () => {
    render(<App />);
    await act(async () => {
      window.location.hash = '#/lesson/2';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Single-Qubit Gates' }, { timeout: 3000 })).toBeInTheDocument();
    expect(document.title).toBe('2. Single-Qubit Gates · Quantum Explorer');
  });

  it('builds page titles', () => {
    expect(pageTitle({ name: 'lesson', id: 7 })).toBe('7. Entanglement · Quantum Explorer');
  });
});
