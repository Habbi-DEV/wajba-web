import { supabase, handle, fail, requireRole, rateLimit } from './_lib.js';
import { ACTIVE_REQUIRED_MESSAGE, isActiveProfile } from './_authz.js';

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX = 3 * 1024 * 1024;

function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

export default handle(async (req, res) => {
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const { user, profile } = await requireRole(req, ['livreur', 'admin']);
  if (profile.role === 'livreur' && !isActiveProfile(profile)) fail(403, ACTIVE_REQUIRED_MESSAGE);
  rateLimit(req, 'upload', 30, 60_000);
  const { fileBase64, contentType } = req.body || {};
  if (!fileBase64 || !TYPES[contentType]) fail(400, 'Only JPEG, PNG or WebP images are allowed');
  const buffer = Buffer.from(fileBase64, 'base64');
  if (buffer.length > MAX) fail(400, 'Image must be smaller than 3 MB');
  const real = sniff(buffer);
  if (!real) fail(400, 'File content is not a valid image');
  const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${TYPES[real]}`;
  const { error } = await supabase.storage.from('media').upload(path, buffer, { contentType: real, upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('media').getPublicUrl(path);
  return res.status(200).json({ url: data.publicUrl });
});
