import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-10 text-sm text-muted-foreground sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded bg-primary text-[9px] font-bold text-primary-foreground">
            OG
          </span>
          <span>© 2026 OG Studio</span>
        </div>
        <nav className="flex gap-6">
          <Link href="/" className="hover:text-foreground">
            Generator
          </Link>
          <Link href="/debug" className="hover:text-foreground">
            Debugger
          </Link>
        </nav>
      </div>
    </footer>
  );
}
