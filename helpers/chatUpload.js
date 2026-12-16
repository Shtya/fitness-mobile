// helpers/chatUpload.js — files of the chat: what may be sent, and sending it.
import apiClient from './apiClient';
import ENV from './env';

const MB = 1024 * 1024;
/** The server's limits (backend chat/upload.config.ts). */
const LIMIT = { image: 12 * MB, video: 50 * MB, file: 25 * MB };
const VIDEO = /^video\/(mp4|quicktime|x-matroska|webm|x-msvideo)$/;
const MAX_FILES = 6;

const mimeOf = file => String(file?.mimeType || (String(file?.type).includes('/') ? file.type : '') || '').toLowerCase();
export function kindOf(file) {
  const mime = mimeOf(file);
  if (mime.startsWith('image/') || (!mime && file?.type === 'image')) return 'image';
  if (mime.startsWith('video/') || (!mime && file?.type === 'video')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'file';
}

/** Picked files in one shape, and the names of those too big for the server. */
export function pickedFiles(assets, already = 0) {
  const files = [];
  const tooBig = [];
  for (const a of assets.slice(0, Math.max(0, MAX_FILES - already))) {
    const kind = kindOf(a);
    const mimeType = mimeOf(a) || { image: 'image/jpeg', video: 'video/mp4' }[kind] || 'application/octet-stream';
    // A video the video door does not know still goes as a file.
    const door = kind === 'image' || (kind === 'video' && VIDEO.test(mimeType)) ? kind : 'file';
    const size = a.fileSize ?? a.size ?? 0;
    const name = a.fileName || a.name || `${kind}-${Date.now()}.${mimeType.split('/')[1]?.replace('quicktime', 'mov') || 'bin'}`;
    if (size > LIMIT[door]) tooBig.push(name);
    else files.push({ uri: a.uri, name, mimeType, size, kind, door, duration: a.voice ? a.duration : undefined });
  }
  return { files, tooBig };
}

/** → what is saved with the message. The address stays relative: the server's host can change. */
export async function uploadFile(file, onProgress) {
  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType });
  const { data } = await apiClient.post(`/chat/upload/${file.door}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    // A video on a slow network takes longer than an ordinary request.
    timeout: 5 * 60 * 1000,
    silentErrors: true,
    onUploadProgress: e => e.total && onProgress?.(e.loaded / e.total),
  });
  const mimeType = data?.mimetype || file.mimeType;
  return { name: data?.originalname || file.name, type: mimeType, mimeType, size: data?.size || file.size || 0, url: data?.url || '', ...(file.duration ? { duration: file.duration } : null) };
}

const ROOT = (ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
/** Address of an attachment: one on the server, or the file on the phone while it waits. */
export function fileUrl(attachment) {
  const url = attachment?.url || attachment?.uri;
  if (!url || /^[a-z]+:/i.test(url)) return url || null;
  return `${ROOT}${url.startsWith('/') ? '' : '/'}${url}`;
}
