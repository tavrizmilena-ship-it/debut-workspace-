export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-[0.18em] text-navy ${className}`}>
      D<span className="relative">É<span className="absolute -right-1 top-0 h-1.5 w-1.5 rounded-full bg-sun" /></span>BUT
    </span>
  );
}

export function AuthShell({ children, subtitle }: { children: React.ReactNode; subtitle: string }) {
  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10 bg-[radial-gradient(ellipse_at_top,_#FDF8EF,_#FAF8F4_60%)]">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Wordmark className="text-2xl" />
          <p className="mt-1 text-sm text-ink-muted">Рабочее пространство</p>
        </div>
        <div className="card p-6 sm:p-7">{children}</div>
        <p className="mt-6 text-center text-xs text-ink-faint">{subtitle}</p>
      </div>
    </main>
  );
}
