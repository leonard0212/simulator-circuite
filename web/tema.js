// Tema deschisă sau întunecată: urmează sistemul până când apeși butonul, apoi rămâne alegerea ta.
var Tema = (() => {
  const KEY = 'sim-tema', R = document.documentElement, mq = matchMedia('(prefers-color-scheme:dark)'); let mine = null; try { mine = localStorage.getItem(KEY); } catch (e) { /* fără stocare */ }
  const now = () => R.dataset.theme || (mq.matches ? 'dark' : 'light'), sun = '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M19.100 4.900l-1.800 1.800M6.700 17.300l-1.800 1.800"/>', moon = '<path d="M20.500 14.500A8.500 8.500 0 0 1 9.500 3.500a8.500 8.500 0 1 0 11 11z"/>';
  const set = t => { R.dataset.theme = t; paint(); };
  function paint() { const b = document.getElementById('tema'); if (!b) return; const d = now() === 'dark'; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d ? sun : moon}</svg>`; b.title = d ? 'Treci la tema deschisă' : 'Treci la tema întunecată'; b.setAttribute('aria-label', b.title); }
  if (mine === 'dark' || mine === 'light') R.dataset.theme = mine; else if (!R.dataset.theme) R.dataset.theme = mq.matches ? 'dark' : 'light';
  mq.addEventListener('change', () => { if (!mine) set(mq.matches ? 'dark' : 'light'); });
  function init() { const b = document.getElementById('tema'); b.onclick = () => { mine = now() === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(KEY, mine); } catch (e) { /* fără stocare */ } set(mine); }; new MutationObserver(paint).observe(R, { attributes: true, attributeFilter: ['data-theme'] }); paint(); }
  return { init, now };
})();
