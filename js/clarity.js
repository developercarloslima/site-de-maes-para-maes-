/**
 * Colo de Mãe — Microsoft Clarity.
 * Project: zlc7at03cg.
 * Only load session recordings and heatmaps after explicit opt-in.
 * An existing Meta-only consent is NOT permission for this new tool.
 * Checkout and payment pages are hosted by Cakto and not tracked here.
 */
(() => {
  'use strict';

  const projectId = String(window.COLO_CONFIG?.clarityProjectId || '').trim();
  if (!/^[a-z0-9]{6,25}$/i.test(projectId)) return;

  const marketingKey = 'colo-de-mae-marketing-consent-v1';
  const clarityKey = 'colo-de-mae-clarity-consent-v1';
  const banner = document.getElementById('cookie-banner');
  let loaded = false;

  const get = key => {
    try { return localStorage.getItem(key); }
    catch { return null; }
  };
  const set = value => {
    try { localStorage.setItem(clarityKey, value); return true; }
    catch { return false; }
  };

  function startClarity() {
    if (loaded || get(marketingKey) !== 'accepted' || get(clarityKey) !== 'accepted') return;
    loaded = true;

    // Official Clarity installation snippet, with project ID from site config.
    (function(c, l, a, r, i, t, y) {
      c[a] = c[a] || function() { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', projectId);

    // Analytics consent only — no additional Microsoft Ads consent.
    window.clarity('consentv2', {
      ad_Storage: 'denied',
      analytics_Storage: 'granted'
    });
  }

  function revokeClarity() {
    set('rejected');
    if (!loaded || typeof window.clarity !== 'function') return;
    window.clarity('consentv2', {
      ad_Storage: 'denied',
      analytics_Storage: 'denied'
    });
    // Official cleanup for existing Clarity cookies and the current session.
    window.clarity('consent', false);
    // Ensures the loaded recorder is no longer present after withdrawing consent.
    window.location.reload();
  }

  // Ask returning users to consent specifically to Clarity.
  if (get(marketingKey) === 'accepted' && get(clarityKey) === null && banner) {
    banner.hidden = false;
  }

  // tracking.js registers these listeners first, updating the marketing key.
  document.getElementById('cookie-accept')?.addEventListener('click', () => {
    if (set('accepted')) startClarity();
  });
  document.getElementById('cookie-reject')?.addEventListener('click', revokeClarity);

  // On a later visit only, reuse the visitor's explicit Clarity choice.
  startClarity();
})();
