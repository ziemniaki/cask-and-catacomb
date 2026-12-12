import { defineSprites } from './sprite-art.js?v=10';
export const SPRITES = {};

export function buildAllSprites() {
  if (typeof document === 'undefined') return;
  defineSprites((id, palette, rows, height = rows.length, width = rows[0].length) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    rows.forEach((row, y) => {
      for (let x = 0; x < canvas.width; x++) {
        const color = palette[row[x]];
        if (!color) continue;
        context.fillStyle = color;
        context.fillRect(x, y, 1, 1);
      }
    });
    SPRITES[id] = canvas;
  });
  SPRITES.item_pour = SPRITES.item_pour_chalice;
}
