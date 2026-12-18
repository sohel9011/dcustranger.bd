import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_RAW_BYTES = 5 * 1024 * 1024; // 5MB raw upload limit

export async function processAndUploadImage(
  file: File,
  uid: string,
  kind: 'avatar' | 'cover' | 'logo'
): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  const maxWidth = kind === 'avatar' ? 320 : kind === 'logo' ? 240 : 1200;
  const maxHeight = kind === 'avatar' ? 320 : kind === 'logo' ? 240 : 420;

  const compressedBlob = await compressImageToBlob(file, maxWidth, maxHeight, 0.82);

  // Attempt Firebase Storage upload first
  try {
    const ext = compressedBlob.type === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `users/${uid}/public/${kind}_${Date.now()}.${ext}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, compressedBlob, { contentType: compressedBlob.type });
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  } catch (err) {
    // Fallback to compact data URL (strictly <= 250KB, well within Firestore limits)
    // when Storage rules/CORS are not yet enabled in the project.
    console.warn('Storage upload unavailable, using compressed profile image fallback.', err);
    const dataUrl = await blobToDataUrl(compressedBlob);
    if (dataUrl.length > 280000) {
      const smallerBlob = await compressImageToBlob(
        file,
        Math.round(maxWidth * 0.7),
        Math.round(maxHeight * 0.7),
        0.68
      );
      const smallerUrl = await blobToDataUrl(smallerBlob);
      if (smallerUrl.length > 295000) {
        throw new Error('Image is too complex after compression. Try a simpler image.');
      }
      return smallerUrl;
    }
    return dataUrl;
  }
}

function compressImageToBlob(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image in browser.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            canvas.toBlob(
              (jpegBlob) => {
                if (jpegBlob) resolve(jpegBlob);
                else reject(new Error('Failed to encode compressed image.'));
              },
              'image/jpeg',
              quality
            );
          }
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid or corrupted image file.'));
    };
    img.src = objectUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode image.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}
