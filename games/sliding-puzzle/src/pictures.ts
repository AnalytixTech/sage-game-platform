/**
 * Our own drawings for picture tiles, each fixed SVG markup in a 0 0 100 100 box (no data from
 * outside goes in). The views show one slice of the drawing on each tile.
 */
export interface SlidingPicture {
  id: string;
  name: string;
  svg: string;
}

export const SLIDING_PICTURES: readonly SlidingPicture[] = [
  {
    id: 'sunset-hills',
    name: 'Sunset over the hills',
    svg:
      '<rect width="100" height="100" fill="#fde68a"/>' +
      '<rect width="100" height="40" fill="#fb923c"/>' +
      '<rect y="40" width="100" height="18" fill="#fdba74"/>' +
      '<circle cx="66" cy="46" r="16" fill="#ef4444"/>' +
      '<path d="M0 62Q22 44 44 60T100 56V100H0z" fill="#65a30d"/>' +
      '<path d="M0 78Q30 60 60 76T100 72V100H0z" fill="#3f6212"/>' +
      '<path d="M12 22q6-5 12 0M24 16q5-4 10 0M70 18q6-5 12 0" stroke="#7c2d12" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<rect x="20" y="66" width="4" height="12" fill="#422006"/><circle cx="22" cy="63" r="7" fill="#166534"/>' +
      '<rect x="78" y="62" width="4" height="12" fill="#422006"/><circle cx="80" cy="59" r="8" fill="#14532d"/>',
  },
  {
    id: 'sailboat',
    name: 'Sailboat on the waves',
    svg:
      '<rect width="100" height="100" fill="#bae6fd"/>' +
      '<circle cx="18" cy="18" r="10" fill="#facc15"/>' +
      '<ellipse cx="70" cy="20" rx="16" ry="6" fill="#ffffff"/><ellipse cx="82" cy="16" rx="10" ry="5" fill="#ffffff"/>' +
      '<rect y="62" width="100" height="38" fill="#0369a1"/>' +
      '<path d="M50 14V60" stroke="#78350f" stroke-width="3"/>' +
      '<path d="M52 16L80 56H52z" fill="#f8fafc"/><path d="M48 22L26 56H48z" fill="#f43f5e"/>' +
      '<path d="M24 60H78L70 72H32z" fill="#92400e"/>' +
      '<path d="M0 78q8-6 16 0t16 0 16 0 16 0 16 0 16 0 16 0M0 90q8-6 16 0t16 0 16 0 16 0 16 0 16 0 16 0" stroke="#e0f2fe" stroke-width="3" fill="none"/>',
  },
  {
    id: 'balloon',
    name: 'Balloon over the fields',
    svg:
      '<rect width="100" height="100" fill="#cffafe"/>' +
      '<path d="M0 74Q50 62 100 74V100H0z" fill="#86efac"/><path d="M0 86Q50 76 100 88V100H0z" fill="#22c55e"/>' +
      '<path d="M50 10C30 10 22 26 26 40c3 10 14 18 20 24h8c6-6 17-14 20-24 4-14-4-30-24-30z" fill="#a855f7"/>' +
      '<path d="M50 10c-8 0-12 16-10 30 1 10 4 18 6 24M50 10c8 0 12 16 10 30-1 10-4 18-6 24" stroke="#fde047" stroke-width="4" fill="none"/>' +
      '<path d="M46 64l-2 8M54 64l2 8" stroke="#713f12" stroke-width="1.5"/><rect x="42" y="72" width="16" height="10" rx="2" fill="#a16207"/>' +
      '<ellipse cx="16" cy="30" rx="10" ry="4" fill="#ffffff"/><ellipse cx="84" cy="46" rx="12" ry="5" fill="#ffffff"/>',
  },
  {
    id: 'lake-tree',
    name: 'Tree by the lake',
    svg:
      '<rect width="100" height="100" fill="#e0f2fe"/>' +
      '<path d="M0 52L20 30 38 50 60 22 82 46 100 34V60H0z" fill="#94a3b8"/>' +
      '<path d="M56 28l4-6 4 6-4 2z" fill="#ffffff"/>' +
      '<rect y="58" width="100" height="42" fill="#4ade80"/>' +
      '<ellipse cx="60" cy="80" rx="34" ry="10" fill="#38bdf8"/><ellipse cx="54" cy="78" rx="12" ry="2" fill="#e0f2fe"/>' +
      '<rect x="18" y="52" width="6" height="26" fill="#78350f"/><circle cx="21" cy="44" r="14" fill="#15803d"/><circle cx="13" cy="52" r="8" fill="#166534"/><circle cx="29" cy="52" r="8" fill="#166534"/>' +
      '<circle cx="82" cy="14" r="7" fill="#fbbf24"/>',
  },
];
