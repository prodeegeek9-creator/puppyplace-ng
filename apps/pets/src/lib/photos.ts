import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { ApiError } from '@/lib/api';

const MAX_SIDE = 1280;

export type Photo = { uri: string; data: string };

// Photos from the gallery (up to `max`) or the camera, made small enough to send
// over mobile data: a 5 MB photo becomes about 0.3 MB. Saving them again also
// drops the place they were taken, which phones store inside the photo.
export async function pickPhotos(from: 'gallery' | 'camera', max: number): Promise<Photo[]> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  let r: ImagePicker.ImagePickerResult;
  if (from === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new ApiError("Allow the camera for PuppyPlace Pets in your phone's settings to take a photo.", 0, null);
    r = await ImagePicker.launchCameraAsync(opts);
  } else {
    // The phone's own photo picker: it needs no permission.
    r = await ImagePicker.launchImageLibraryAsync({ ...opts, allowsMultipleSelection: max > 1, selectionLimit: max });
  }
  const photos: Photo[] = [];
  for (const a of (r.assets ?? []).slice(0, max)) photos.push(await shrink(a.uri));
  return photos;
}

async function shrink(uri: string): Promise<Photo> {
  try {
    const image = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
    const r = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    return { uri: r.uri, data: `data:image/jpeg;base64,${r.base64}` };
  } catch {
    throw new ApiError("One of those photos couldn't be opened. Try another one.", 0, null);
  }
}
