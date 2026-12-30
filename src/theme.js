function color(hue, saturation, lightness) {
  const s = saturation / 100;
  const l = lightness / 100;
  const channel = (offset) => {
    const k = ((hue + offset) % 360 + 360) % 360 / 30;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * value).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(240)}${channel(120)}`;
}

function palette(hue) {
  return {
    bg: color(hue, 10, 8),
    panel: color(hue, 10, 12),
    border: color(hue, 10, 24),
    text: '#edf0e9',
    muted: '#a5ada9',
    accent: color(hue, 65, 78),
    'accent-hover': color(hue, 65, 85),
    'accent-ink': '#141817',
    light: color(hue, 20, 75),
    dark: color(hue, 20, 56),
    'white-light': color(hue - 40, 55, 75),
    'white-dark': color(hue - 40, 55, 64),
    'white-edge': color(hue - 40, 30, 18),
    'black-light': color(hue + 110, 45, 75),
    'black-dark': color(hue + 110, 45, 64),
    'black-edge': color(hue + 110, 30, 18),
    suggestion: color(hue + 190, 75, 76),
    'marker-edge': '#141817',
    'check-square': '#ce8077'
  };
}

export const themes = [
  { id: 'green', name: 'Green', colors: palette(90) },
  { id: 'blue', name: 'Blue', colors: palette(210) },
  { id: 'purple', name: 'Purple', colors: palette(270) },
  { id: 'rose', name: 'Rose', colors: palette(340) },
  { id: 'amber', name: 'Amber', colors: palette(35) },
  { id: 'teal', name: 'Teal', colors: palette(180) }
];

export function getTheme(id) {
  const theme = themes.find((entry) => entry.id === id);
  if (!theme) throw new Error('Unrecognized color theme');
  return theme;
}

export function initializeTheme(notify) {
  const storageKey = 'midnight-chess-theme';
  const root = document.documentElement;
  const grid = document.getElementById('theme-grid');
  const apply = (theme) => {
    for (const [name, value] of Object.entries(theme.colors)) root.style.setProperty(`--${name}`, value);
    root.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]').content = theme.colors.bg;
  };
  let current = themes[0];
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) current = getTheme(saved);
  } catch (error) {
    console.warn('Unable to restore the color theme:', error);
    notify('Your saved theme could not be loaded. Using Green.', 'theme');
  }
  apply(current);
  for (const theme of themes) {
    const label = document.createElement('label');
    label.className = 'theme-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'color-theme';
    input.value = theme.id;
    input.checked = theme.id === current.id;
    const swatch = document.createElement('span');
    swatch.className = 'theme-swatch';
    swatch.style.setProperty('--swatch', theme.colors.accent);
    swatch.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.textContent = theme.name;
    label.append(input, swatch, name);
    grid.append(label);
    input.addEventListener('change', () => {
      if (!input.checked) return;
      apply(theme);
      try {
        localStorage.setItem(storageKey, theme.id);
        const notice = document.getElementById('notice');
        if (notice.dataset.kind === 'theme') notice.hidden = true;
      } catch (error) {
        console.warn('Unable to save the color theme:', error);
        notify('This browser could not save your theme. It will apply until you reload.', 'theme');
      }
    });
  }
  document.getElementById('theme-open').addEventListener('click', () => {
    document.getElementById('theme-dialog').showModal();
    grid.querySelector('input:checked').focus();
  });
}
