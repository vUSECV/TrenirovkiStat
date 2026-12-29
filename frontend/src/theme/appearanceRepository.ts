import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';

import { themeIds } from './theme';

const settingsKey = 'appearance';
const appearanceSchema = z.object({
  photo: z.string().regex(/^photo-\d+\.[a-z0-9]+$/).nullable(),
  darkness: z.number().int().min(0).max(65),
  blur: z.number().int().min(0).max(24),
  panelBlur: z.number().int().min(0).max(24).optional().catch(undefined),
  theme: z.enum(themeIds).catch('green'),
  background: z.enum(['default', 'photo', 'solid']).optional().catch(undefined),
}).transform(({ background, panelBlur, ...appearance }) => ({
  ...appearance,
  panelBlur: panelBlur ?? appearance.blur,
  background: background ?? (appearance.photo ? 'photo' : 'default'),
} as const));

export type Appearance = z.infer<typeof appearanceSchema>;
export type AppearanceChange = (previous: Appearance) => Appearance | null | Promise<Appearance | null>;
export const defaultAppearance: Appearance = { photo: null, darkness: 24, blur: 14, panelBlur: 14, theme: 'green', background: 'default' };

function folder() {
  return new Directory(Paths.document, 'wallpaper');
}

export function wallpaperFile(name: string) {
  return new File(folder(), name);
}

export async function readAppearance(): Promise<Appearance> {
  const saved = await Storage.getItem(settingsKey);
  if (!saved) return defaultAppearance;
  const parsed = appearanceSchema.safeParse(JSON.parse(saved));
  if (!parsed.success) return defaultAppearance;
  const appearance = parsed.data;
  const photo = appearance.photo && wallpaperFile(appearance.photo).exists ? appearance.photo : null;
  return { ...appearance, photo, background: appearance.background === 'photo' && !photo ? 'default' : appearance.background };
}

export async function saveAppearance(appearance: Appearance) {
  await Storage.setItem(settingsKey, JSON.stringify(appearance));
}

export function removeWallpaper(name: string | null) {
  if (!name) return;
  try {
    const file = wallpaperFile(name);
    if (file.exists) file.delete();
  } catch {
    return;
  }
}

export async function pickWallpaper() {
  const selection = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (selection.canceled) return null;
  const directory = folder();
  directory.create({ intermediates: true, idempotent: true });
  const image = selection.result;
  const extension = image.extension.toLowerCase().replace(/^\./, '');
  const name = `photo-${Date.now()}.${/^[a-z0-9]{1,6}$/.test(extension) ? extension : 'jpg'}`;
  const target = new File(directory, name);
  try {
    await image.copy(target);
    await Image.loadAsync({ uri: target.uri }, { maxWidth: 768, maxHeight: 1280 });
    return name;
  } catch (error) {
    removeWallpaper(name);
    throw error;
  }
}
