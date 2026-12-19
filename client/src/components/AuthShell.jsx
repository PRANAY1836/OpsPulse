/** Shared frame for the login and register screens. */
export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__brand">
          <span className="brand__logo" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="26" height="26">
              <path d="M4 17h6l3-8 5 15 3-7h7" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          OpsPulse
        </div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <div className="auth__footer">{footer}</div>
      </div>
      <aside className="auth__aside">
        <h2>Know what&apos;s broken. Fix it faster.</h2>
        <ul>
          <li>Report incidents with severity and owner in seconds</li>
          <li>Move them through a clear lifecycle with a full timeline</li>
          <li>Track Mean Time To Resolve (MTTR) per severity</li>
        </ul>
      </aside>
    </div>
  );
}
