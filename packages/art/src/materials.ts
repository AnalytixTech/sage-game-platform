import type { Material, MaterialName } from '@sagegames/react-headless';

/** Board materials for `graphics.boards`. */
export const materials: Record<MaterialName, Material> = {
  iroko: { light: '#c98146', base: '#99592c', dark: '#6b3817' },
  ebony: { light: '#6d5a54', base: '#3a2d2a', dark: '#171010', grain: 0.8 },
  stone: { light: '#c9cdc8', base: '#969d99', dark: '#5f6764', grain: 0.4 },
  night: { light: '#5a67bb', base: '#2f3773', dark: '#151739', grain: 0 },
};
