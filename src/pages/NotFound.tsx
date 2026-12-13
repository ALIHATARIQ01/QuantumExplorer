export function NotFound({ path }: { path: string }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <p className="text-6xl font-bold text-leaf-600">404</p>
      <h1 className="mt-4 text-2xl font-bold text-stone-900">This state has zero amplitude.</h1>
      <p className="mt-2 text-stone-600">
        There is no page at <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-sm">{path}</code>. Measuring it will never give a result.
      </p>
      <a href="#/" className="mt-6 inline-block rounded-xl ink-btn leaf-btn px-5 py-3 font-semibold">
        Back to the course
      </a>
    </div>
  );
}
