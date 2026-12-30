import test from 'node:test';
import assert from 'node:assert/strict';
import { themes, customTheme, restoreTheme } from '../dist/theme.js';

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('every theme meets text and board-coordinate contrast thresholds', () => {
  for (const { name, colors } of themes) {
    for (const surface of ['bg', 'panel']) {
      for (const foreground of ['text', 'muted', 'accent']) {
        assert.ok(contrast(colors[foreground], colors[surface]) >= 4.5, `${name}: ${foreground} on ${surface}`);
      }
    }
    for (const surface of ['accent', 'accent-hover']) {
      assert.ok(contrast(colors['accent-ink'], colors[surface]) >= 4.5, `${name}: button text on ${surface}`);
    }
    for (const square of ['light', 'dark', 'white-light', 'white-dark', 'black-light', 'black-dark', 'check-square']) {
      assert.ok(contrast(colors['marker-edge'], colors[square]) >= 4.5, `${name}: coordinates on ${square}`);
    }
  }
});

test('move outlines and two-tone selection and suggestion markers remain visible in every theme', () => {
  for (const { name, colors } of themes) {
    for (const side of ['white', 'black']) {
      for (const shade of ['light', 'dark']) {
        assert.ok(contrast(colors[`${side}-edge`], colors[`${side}-${shade}`]) >= 3, `${name}: ${side} destination on ${shade}`);
      }
      assert.ok(contrast(colors[`${side}-light`], colors.panel) >= 3, `${name}: ${side} legend`);
    }
    for (const marker of ['accent', 'suggestion']) {
      assert.ok(contrast(colors[marker], colors['marker-edge']) >= 3, `${name}: ${marker} against marker border`);
      assert.ok(contrast(colors[marker], colors.panel) >= 3, `${name}: ${marker} on panel`);
    }
  }
});

test('custom RGB palettes preserve readable input colors and adjust dark extremes without losing the source', () => {
  assert.equal(customTheme('#A2C7EB').colors.accent, '#a2c7eb');
  for (const hex of ['#000000', '#0000ff', '#220033', '#010101']) {
    const theme = customTheme(hex);
    assert.equal(theme.color, hex);
    assert.notEqual(theme.colors.accent, hex);
    assert.ok(contrast(theme.colors.accent, theme.colors.panel) >= 4.5);
  }
  const white = customTheme('#ffffff');
  assert.equal(white.colors.accent, '#ffffff');
  const gray = customTheme('#808080');
  assert.equal(gray.colors.light.slice(1, 3), gray.colors.light.slice(3, 5));
  assert.equal(gray.colors.light.slice(3, 5), gray.colors.light.slice(5, 7));
});

test('custom themes meet contrast requirements across a 4096-color RGB sample including black, white and primaries', () => {
  for (let r = 0; r <= 255; r += 17) {
    for (let g = 0; g <= 255; g += 17) {
      for (let b = 0; b <= 255; b += 17) {
        const hex = `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
        const { colors } = customTheme(hex);
        for (const surface of ['bg', 'panel']) {
          for (const foreground of ['text', 'muted', 'accent']) {
            assert.ok(contrast(colors[foreground], colors[surface]) >= 4.5, `${hex}: ${foreground} on ${surface}`);
          }
        }
        for (const surface of ['accent', 'accent-hover']) {
          assert.ok(contrast(colors['accent-ink'], colors[surface]) >= 4.5, `${hex}: button on ${surface}`);
        }
        for (const square of ['light', 'dark', 'white-light', 'white-dark', 'black-light', 'black-dark', 'check-square']) {
          assert.ok(contrast(colors['marker-edge'], colors[square]) >= 4.5, `${hex}: coordinates on ${square}`);
        }
        for (const side of ['white', 'black']) {
          for (const shade of ['light', 'dark']) {
            assert.ok(contrast(colors[`${side}-edge`], colors[`${side}-${shade}`]) >= 3, `${hex}: ${side} on ${shade}`);
          }
          assert.ok(contrast(colors[`${side}-light`], colors.panel) >= 3, `${hex}: ${side} legend`);
        }
        assert.ok(contrast(colors.suggestion, colors['marker-edge']) >= 3, `${hex}: suggestion border`);
        assert.ok(contrast(colors.suggestion, colors.panel) >= 3, `${hex}: suggestion legend`);
      }
    }
  }
});

test('custom colors restore alongside existing preset saves and malformed colors are rejected', () => {
  for (const preset of themes) assert.deepEqual(restoreTheme(preset.id), preset);
  const theme = customTheme('#12abef');
  assert.deepEqual(restoreTheme(JSON.stringify({ id: theme.id, color: theme.color })), theme);
  for (const value of ['#123', 'red', '#12345678', '#gggggg', null, 123456]) {
    assert.throws(() => customTheme(value));
    assert.throws(() => restoreTheme(JSON.stringify({ id: 'custom', color: value })));
  }
  for (const saved of ['{', '{"id":"other","color":"#ffffff"}', '{"id":"custom"}', '__proto__']) {
    assert.throws(() => restoreTheme(saved));
  }
});
