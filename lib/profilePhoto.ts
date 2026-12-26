/**
 * The profile picture is a file in the app's private documents folder. Only its file
 * name is saved in settings, because the folder's full path can change between installs.
 */
import { Directory, File, Paths } from 'expo-file-system';

const folder = () => new Directory(Paths.document, 'profile');

/** Larger files are refused: they are slow to draw and never needed for an avatar. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

export function photoUri(fileName: string): string {
  return new File(folder(), fileName).uri;
}

/** Copies the picked picture into the app and returns the new file name. */
export function storePhoto(sourceUri: string, originalName: string): string {
  const source = new File(sourceUri);
  if ((source.size ?? 0) > MAX_PHOTO_BYTES) throw new Error('That picture is larger than 15 MB. Please choose a smaller one.');
  const extension = /\.(jpe?g|png|webp|gif|heic)$/i.exec(originalName)?.[0].toLowerCase() ?? '.jpg';
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true });
  // A new name each time, so the old picture is not shown from the image cache
  const fileName = `avatar-${Date.now()}${extension}`;
  source.copy(new File(dir, fileName));
  return fileName;
}

export function deletePhoto(fileName: string | null) {
  if (!fileName) return;
  try {
    const file = new File(folder(), fileName);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('Could not delete the old profile picture:', error);
  }
}
