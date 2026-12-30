const shapes = {
  p: '<circle cx="32" cy="18" r="8"/><path d="M25 29h14l-3 7 6 13H22l6-13z"/><path d="M20 50h24v6H20z"/>',
  r: '<path d="M19 11h7v8h6v-8h6v8h7v-8h4v17l-7 5 2 17H20l2-17-7-5V11z"/><path d="M18 50h28v6H18zM23 32h18"/>',
  n: '<path d="m22 13 3-7 9 9 9 4 5 11-2 20H20l2-11 13-9-11 3-9-5 5-10z"/><path d="m22 13 10 5-9 12M35 30l-1 13M18 50h30v6H18z"/><circle cx="30" cy="23" r="1.5" fill="currentColor" stroke="none"/>',
  b: '<path d="M32 9c-15 12-14 21-4 26l-6 14h20l-6-14c10-5 11-14-4-26z"/><path d="m36 17-8 12M24 37h16M18 50h28v6H18z"/><circle cx="32" cy="8" r="3"/>',
  q: '<path d="m17 23 7 6 8-12 8 12 7-6-7 23H24z"/><path d="M23 43h18l3 7H20zM18 50h28v6H18z"/><circle cx="15" cy="19" r="4"/><circle cx="32" cy="12" r="4"/><circle cx="49" cy="19" r="4"/>',
  k: '<path d="M32 7v14M26 12h12"/><path d="M32 26c-10-13-24 0-13 12l5 9h16l5-9c11-12-3-25-13-12z"/><path d="M32 25v15M24 44h16l4 6H20zM18 50h28v6H18z"/>'
};

export const pieceNames = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };

export function pieceSVG(type, color) {
  const white = color === 'w';
  return `<svg class="piece" viewBox="0 0 64 64" aria-hidden="true" fill="${white ? '#f5f0df' : '#26312d'}" stroke="${white ? '#4e5947' : '#b0bba3'}" color="${white ? '#4e5947' : '#b0bba3'}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${shapes[type]}</svg>`;
}
