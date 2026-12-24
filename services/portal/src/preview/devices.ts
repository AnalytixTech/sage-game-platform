/** The screens a preview can show, and how to fit one in the space there is. Pure, so it's unit-tested. */

export type DeviceId = 'phone' | 'tablet' | 'web';

export interface Device {
  id: DeviceId;
  label: string;
  /** What the game sees as its window, in CSS pixels, held upright. */
  width: number;
  height: number;
  /** The frame drawn around the screen. */
  bezel: number;
  radius: number;
  /** Height of the browser bar above the screen. */
  bar: number;
  rotates: boolean;
}

export const DEVICES: Device[] = [
  { id: 'phone', label: 'Phone', width: 390, height: 844, bezel: 11, radius: 46, bar: 0, rotates: true },
  { id: 'tablet', label: 'Tablet', width: 820, height: 1180, bezel: 18, radius: 32, bar: 0, rotates: true },
  { id: 'web', label: 'Web', width: 1280, height: 800, bezel: 1, radius: 12, bar: 40, rotates: false },
];

export const deviceOf = (id: DeviceId): Device => DEVICES.find((d) => d.id === id) ?? DEVICES[0];

/** The screen's size the way it is being held. */
export function screenOf(device: Device, sideways: boolean): { width: number; height: number } {
  return sideways && device.rotates ? { width: device.height, height: device.width } : { width: device.width, height: device.height };
}

/** The whole device, frame included. */
export function outerOf(device: Device, sideways: boolean): { width: number; height: number } {
  const screen = screenOf(device, sideways);
  return { width: screen.width + device.bezel * 2, height: screen.height + device.bezel * 2 + device.bar };
}

/** How much to shrink a device so all of it fits. Never enlarged, so text stays sharp and true to size. */
export function fitScale(device: Device, sideways: boolean, space: { width: number; height: number }): number {
  const outer = outerOf(device, sideways);
  if (space.width <= 0 || space.height <= 0) return 1;
  return Math.min(1, space.width / outer.width, space.height / outer.height);
}
