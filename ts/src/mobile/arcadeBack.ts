// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: the arcade back control. The site injects "← RFD Arcade" (#rfd-arcade-return, from the site repo's
// static/arcade-return.js) into every build opened outside the cabinet, fixed at top:8px left:8px, where it covered
// game titles and sat under phone notches. This adopts that pill rather than adding a second one: the kit stylesheet
// moves it into the safe area and shrinks it to its arrow on phones (the full text stays as its accessible name), and
// html.mk-has-return sets --mk-top-reserve so a game's top bar can pad below it. Nothing here changes the site.

export const RETURN_ID = 'rfd-arcade-return';
/** A page's own way back to the arcade (the Studio GameShell's "← Arcade"). When one is on the page the site pill is a
 *  duplicate laid over the page header, so it is hidden (html.mk-own-back) instead of moved. */
export const OWN_BACK = '[data-arcade-back], .game-shell-back';

export function adoptArcadeReturn(doc: Document = document): { present: () => boolean; destroy: () => void } {
  const root = doc.documentElement;
  const sync = () => {
    const a = doc.getElementById(RETURN_ID);
    const own = !!doc.querySelector(OWN_BACK);
    root.classList.toggle('mk-own-back', !!a && own);
    root.classList.toggle('mk-has-return', !!a && !own);
    if (a && !a.getAttribute('aria-label')) a.setAttribute('aria-label', (a.textContent || 'RFD Arcade').replace(/^\W+/, '').trim() || 'RFD Arcade');
  };
  sync();
  const Obs = doc.defaultView?.MutationObserver;
  const mo = Obs ? new Obs(sync) : null;
  mo?.observe(doc.body, { childList: true, subtree: true });
  return {
    present: () => !!doc.getElementById(RETURN_ID),
    destroy: () => {
      mo?.disconnect();
      root.classList.remove('mk-has-return', 'mk-own-back');
    },
  };
}
