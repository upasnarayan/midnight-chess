import test from 'node:test';
import assert from 'node:assert/strict';
import { themes } from '../dist/theme.js';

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
