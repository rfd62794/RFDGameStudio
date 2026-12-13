// FourDoors.tsx — Four-doors cross-site header and footer for the Arcade.
// Per RFD_IT_Services_Site docs/four-doors.md: the four doors, in order, are
// Consulting, Blog, Arcade, Play; the Arcade is the current door. Exactly one
// switcher per page, in <nav aria-label="Ecosystem">, with aria-current="true"
// on the current door; the footer names the four doors again and marks the
// current one "(you are here)".
//
// Styling comes from the shared site tokens (https://rfditservices.com/site-tokens.css,
// loaded in ts/index.html); the CSS in ts/src/ui/base.css uses var(--nav-*, …)
// fallbacks with the same Emerald values, so the nav still renders correctly
// until that file is live. Rendered above the existing headers in GameSelector,
// GameShell, and StatusBoardPage — never in embed mode (?embed=1), where the
// cabinet owns navigation.

const DOORS = [
  { label: 'Consulting', href: 'https://rfditservices.com/' },
  { label: 'Blog', href: 'https://blog.rfditservices.com/' },
  { label: 'Arcade', href: 'https://games.rfditservices.com/' },
  { label: 'Play', href: 'https://play.rfditservices.com/' },
] as const;

const CURRENT_DOOR = 'Arcade';

/** Cross-site header: skip link, brand, the four-doors switcher, Contact. */
export function FourDoors() {
  return (
    <>
      <a className="rfd-skip" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <a className="rfd-brand" href="https://rfditservices.com/">
          RFD IT Services
        </a>
        <nav className="rfd-doors" aria-label="Ecosystem">
          <ul>
            {DOORS.map((door) => (
              <li key={door.label}>
                {door.label === CURRENT_DOOR ? (
                  <a href={door.href} aria-current="true">
                    {door.label}
                  </a>
                ) : (
                  <a href={door.href}>{door.label}</a>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <a className="rfd-contact" href="https://rfditservices.com/contact/">
          Contact
        </a>
      </header>
    </>
  );
}

/** Cross-site footer: the four doors again, current door marked "(you are here)". */
export function FourDoorsFooter() {
  return (
    <footer className="rfd-doors-footer">
      <ul>
        {DOORS.map((door) => (
          <li key={door.label}>
            {door.label === CURRENT_DOOR ? (
              <span className="rfd-door-here">Arcade (you are here)</span>
            ) : (
              <a href={door.href}>{door.label}</a>
            )}
          </li>
        ))}
      </ul>
    </footer>
  );
}
