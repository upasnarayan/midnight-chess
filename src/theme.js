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

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function lighten(hex, amount) {
  return `#${hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16);
    return Math.round(value + (255 - value) * amount).toString(16).padStart(2, '0');
  }).join('')}`;
}

function readableColor(hex, background) {
  let adjusted = hex;
  for (let step = 1; (luminance(adjusted) + 0.05) / (luminance(background) + 0.05) < 4.5; step++) {
    adjusted = lighten(hex, step / 100);
  }
  return adjusted;
}

export function customTheme(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('Use a six-digit RGB color.');
  hex = hex.toLowerCase();
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const hue = delta === 0 ? 0 : 60 * (max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4);
  const saturation = delta === 0 ? 0 : 100 * delta / (1 - Math.abs(max + min - 1));
  const colors = palette(hue);
  colors.bg = color(hue, Math.min(saturation, 10), 8);
  colors.panel = color(hue, Math.min(saturation, 10), 12);
  colors.border = color(hue, Math.min(saturation, 10), 24);
  colors.light = color(hue, Math.min(saturation, 20), 75);
  colors.dark = color(hue, Math.min(saturation, 20), 60);
  for (const square of ['light', 'dark', 'white-light', 'white-dark', 'black-light', 'black-dark']) {
    colors[square] = readableColor(colors[square], colors['marker-edge']);
  }
  colors.accent = readableColor(hex, colors.panel);
  colors['accent-hover'] = lighten(colors.accent, 0.15);
  return { id: 'custom', name: 'Custom', color: hex, colors };
}

export function restoreTheme(saved) {
  if (saved.startsWith('{')) {
    const data = JSON.parse(saved);
    if (data?.id !== 'custom') throw new Error('Unrecognized saved color theme');
    return customTheme(data.color);
  }
  return getTheme(saved);
}

export function initializeTheme(notify) {
  const storageKey = 'midnight-chess-theme';
  const root = document.documentElement;
  const grid = document.getElementById('theme-grid');
  const picker = document.getElementById('theme-color');
  const channels = ['red', 'green', 'blue'].map((name) => document.getElementById(`theme-${name}`));
  const errorMessage = document.getElementById('theme-color-error');
  const apply = (theme) => {
    for (const [name, value] of Object.entries(theme.colors)) root.style.setProperty(`--${name}`, value);
    root.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]').content = theme.colors.bg;
  };
  let current = themes[0];
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) current = restoreTheme(saved);
  } catch (error) {
    console.warn('Unable to restore the color theme:', error);
    notify('Your saved theme could not be loaded. Using Green.', 'theme');
  }
  let custom = current.id === 'custom' ? current : customTheme(current.colors.accent);
  const syncColorInputs = () => {
    picker.value = custom.color;
    custom.color.slice(1).match(/../g).forEach((value, index) => {
      channels[index].value = Number.parseInt(value, 16);
    });
    document.getElementById('theme-hex').value = custom.color.toUpperCase();
    errorMessage.hidden = true;
    for (const input of channels) input.removeAttribute('aria-invalid');
  };
  const select = (theme) => {
    apply(theme);
    try {
      const saved = theme.id === 'custom' ? JSON.stringify({ id: 'custom', color: theme.color }) : theme.id;
      localStorage.setItem(storageKey, saved);
      const notice = document.getElementById('notice');
      if (notice.dataset.kind === 'theme') notice.hidden = true;
    } catch (error) {
      console.warn('Unable to save the color theme:', error);
      notify('This browser could not save your theme. It will apply until you reload.', 'theme');
    }
  };
  syncColorInputs();
  apply(current);
  for (const theme of [...themes, custom]) {
    const label = document.createElement('label');
    label.className = 'theme-option';
    if (theme.id === 'custom') label.classList.add('custom-theme-option');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'color-theme';
    input.value = theme.id;
    input.checked = theme.id === current.id;
    const swatch = document.createElement('span');
    swatch.className = 'theme-swatch';
    swatch.style.setProperty('--swatch', theme.color || theme.colors.accent);
    swatch.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.textContent = theme.name;
    label.append(input, swatch, name);
    grid.append(label);
    input.addEventListener('change', () => {
      if (!input.checked) return;
      syncColorInputs();
      select(theme.id === 'custom' ? custom : theme);
    });
  }
  const updateCustom = (hex) => {
    custom = customTheme(hex);
    syncColorInputs();
    grid.querySelector('input[value="custom"]').checked = true;
    grid.querySelector('.custom-theme-option .theme-swatch').style.setProperty('--swatch', custom.color);
    select(custom);
  };
  picker.addEventListener('input', () => updateCustom(picker.value));
  for (const input of channels) {
    input.addEventListener('input', () => {
      let valid = true;
      for (const channel of channels) {
        const invalid = channel.value.trim() === '' || !channel.validity.valid;
        if (invalid) channel.setAttribute('aria-invalid', 'true');
        else channel.removeAttribute('aria-invalid');
        valid &&= !invalid;
      }
      errorMessage.hidden = valid;
      if (!valid) return;
      const hex = `#${channels.map((channel) => Number(channel.value).toString(16).padStart(2, '0')).join('')}`;
      updateCustom(hex);
    });
  }
  document.getElementById('theme-open').addEventListener('click', () => {
    document.getElementById('theme-dialog').showModal();
    grid.querySelector('input:checked').focus();
  });
}
