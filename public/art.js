// Flat illustrations for products that don't have a photo yet.
window.bakeryArt = function (id, size = 100) {
  const s = (body) => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
  const chips = (pts, c = '#4a2616') => pts.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.8}" fill="${c}"/>`).join('');
  const cookieBase = '<circle cx="50" cy="52" r="40" fill="#c98a4b"/><circle cx="50" cy="50" r="40" fill="#e3ad6c"/>';
  switch (id) {
    case 'oatmeal':
      return s(cookieBase +
        chips([[34, 36, 5], [62, 32, 4], [70, 56, 5], [42, 64, 4.5], [55, 50, 3.5]]) +
        chips([[46, 30, 2.5], [28, 54, 2.5], [60, 70, 2.5], [74, 42, 2]], '#f6dcaf') +
        chips([[36, 50, 3], [58, 62, 2.6]], '#8a3b2b'));
    case 'smores':
      return s(cookieBase +
        '<rect x="34" y="30" width="30" height="24" rx="7" fill="#fff6ea" transform="rotate(-10 49 42)"/><rect x="36" y="44" width="26" height="8" rx="4" fill="#f2c993" transform="rotate(-10 49 48)"/>' +
        chips([[30, 58, 5], [56, 68, 5.5], [72, 50, 4.5], [40, 72, 3.5]]));
    case 'brownies':
      return s('<rect x="14" y="20" width="72" height="64" rx="12" fill="#3b1d12"/><rect x="14" y="16" width="72" height="62" rx="12" fill="#5c2f1d"/>' +
        '<path d="M26 36c8-4 14 4 22 0s14-6 26 0" stroke="#7a4430" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M28 58c10-3 18 3 30-1" stroke="#7a4430" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        chips([[34, 28, 4.5], [64, 44, 5], [44, 50, 4], [70, 66, 4], [30, 68, 4.5]], '#e0b47a'));
    case 'cheese_rolls':
      return s('<ellipse cx="50" cy="68" rx="40" ry="18" fill="#c98a4b"/><path d="M10 66c0-26 18-44 40-44s40 18 40 44z" fill="#ebb46e"/>' +
        '<path d="M22 46c8-8 20-12 28-12s20 4 28 12c-6 4-10 2-14 6-4-4-10-2-14 2-4-4-10-6-14-2-4-4-8-4-14-6z" fill="#ffd166"/>' +
        '<path d="M30 60c6 2 12 2 18 0M54 62c6 2 12 2 16 0" stroke="#c98a4b" stroke-width="2.5" stroke-linecap="round" fill="none"/>');
    case 'brownie_cookies':
      return s('<circle cx="50" cy="52" r="40" fill="#3b1d12"/><circle cx="50" cy="50" r="40" fill="#5c2f1d"/>' +
        chips([[32, 34, 6], [60, 30, 5], [72, 52, 6], [44, 58, 5.5], [58, 70, 5], [30, 62, 4.5], [50, 42, 4]], '#d9a066'));
    case 'choco_donut':
      return donut(s);
    default:
      return s('<circle cx="50" cy="50" r="38" fill="#e3ad6c"/><circle cx="50" cy="50" r="38" fill="none" stroke="#c98a4b" stroke-width="4"/>');
  }
};

function donut(s) {
  const sprinkles = [[30, 30, 20], [62, 24, -30], [76, 50, 70], [70, 72, 10], [40, 78, -50], [22, 56, 40], [50, 22, 90], [80, 36, -10]]
    .map(([x, y, r], i) => `<rect x="${x - 4}" y="${y - 1.6}" width="8" height="3.2" rx="1.6" fill="${['#ffd166', '#ffffff', '#b39af0'][i % 3]}" transform="rotate(${r} ${x} ${y})"/>`).join('');
  const m = 'hole' + Math.random().toString(36).slice(2, 8);
  return s(`<defs><mask id="${m}"><rect width="100" height="100" fill="#fff"/><circle cx="50" cy="50" r="12" fill="#000"/></mask></defs><g mask="url(#${m})">` +
    '<circle cx="50" cy="53" r="42" fill="#c98a4b"/><circle cx="50" cy="50" r="42" fill="#e9b77d"/>' +
    '<path d="M50 12c20 0 36 14 37 32 1 6-4 4-5 10-1 5 4 10-2 14-5 3-7-3-12 0s-3 10-10 10-6-6-12-6-8 6-14 2-1-9-6-12-8 2-9-6c-1-8 4-6 3-13C22 26 32 12 50 12z" fill="#4a2616"/>' +
    sprinkles + '<circle cx="50" cy="50" r="15" fill="none" stroke="#3b1d12" stroke-width="3"/></g>');
}
