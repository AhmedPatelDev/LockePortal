import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { resetSiteIcon, saveSiteIcon } from '@/lib/db';
import { resolveIconUrl } from '@/lib/icons';

const MAX_ICON_BYTES = 256 * 1024; // 256 KB

const ALLOWED_EXTENSIONS = new Set(['.png', '.svg', '.ico', '.webp']);
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/webp',
]);

function detectIconMime(buf, declaredMime = '', filename = '') {
  if (!buf || buf.length === 0) return '';

  // PNG magic bytes: 89 50 4E 47
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }

  // WEBP magic bytes: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // ICO / CUR magic bytes: 00 00 01 00 or 00 00 02 00
  if (
    buf.length >= 6 &&
    buf[0] === 0x00 &&
    buf[1] === 0x00 &&
    (buf[2] === 0x01 || buf[2] === 0x02) &&
    buf[3] === 0x00
  ) {
    return 'image/x-icon';
  }

  // SVG XML content check
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
  const mimeLower = String(declaredMime || '').split(';')[0].trim().toLowerCase();
  if (ext === '.svg' || mimeLower === 'image/svg+xml' || !ALLOWED_EXTENSIONS.has(ext)) {
    const head = buf.subarray(0, Math.min(buf.length, 2048)).toString('utf8');
    if (/<svg[\s>]/i.test(head)) {
      return 'image/svg+xml';
    }
  }

  if (ALLOWED_MIME_TYPES.has(mimeLower) && ALLOWED_EXTENSIONS.has(ext)) {
    if (mimeLower === 'image/vnd.microsoft.icon') return 'image/x-icon';
    return mimeLower;
  }

  return '';
}

function previewUrlFor(system) {
  const version = system?.site_icon_updated_at || '';
  return version
    ? `/api/site-icon?v=${encodeURIComponent(version)}`
    : '/api/site-icon';
}

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('multipart/form-data')) {
    let form;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: 'Invalid multipart form data.' },
        { status: 400 }
      );
    }

    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json(
        { error: 'Please select an icon file to upload (.png, .svg, .ico, .webp).' },
        { status: 400 }
      );
    }

    const filename = typeof file.name === 'string' ? file.name : '';
    const dotIdx = filename.lastIndexOf('.');
    const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
    const declaredMime = String(file.type || '').split(';')[0].trim().toLowerCase();

    if (
      ext &&
      !ALLOWED_EXTENSIONS.has(ext) &&
      declaredMime &&
      !ALLOWED_MIME_TYPES.has(declaredMime)
    ) {
      return NextResponse.json(
        { error: 'Unsupported file format. Upload a .png, .svg, .ico, or .webp file.' },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length === 0) {
      return NextResponse.json(
        { error: 'Uploaded file is empty.' },
        { status: 400 }
      );
    }
    if (buf.length > MAX_ICON_BYTES) {
      return NextResponse.json(
        { error: 'Icon file must be 256 KB or smaller.' },
        { status: 400 }
      );
    }

    const detectedMime = detectIconMime(buf, declaredMime, filename);
    if (!detectedMime) {
      return NextResponse.json(
        { error: 'Invalid or corrupt icon file. Supported types: PNG, SVG, ICO, WEBP.' },
        { status: 400 }
      );
    }

    const system = saveSiteIcon({
      icon: 'upload',
      mime: detectedMime,
      dataBase64: buf.toString('base64'),
    });

    return NextResponse.json({
      ok: true,
      system,
      previewUrl: previewUrlFor(system),
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const trimmed = typeof body?.icon === 'string' ? body.icon.trim() : '';
  if (!trimmed) {
    const system = resetSiteIcon();
    return NextResponse.json({
      ok: true,
      system,
      previewUrl: previewUrlFor(system),
    });
  }

  if (trimmed.length > 512) {
    return NextResponse.json(
      { error: 'Icon URL or slug must be 512 characters or fewer.' },
      { status: 400 }
    );
  }

  const resolved = resolveIconUrl(trimmed);
  let valid = false;
  if (resolved.startsWith('/api/icon/')) {
    valid = true;
  } else if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
    try {
      const parsed = new URL(resolved);
      valid = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    return NextResponse.json(
      {
        error:
          'Enter a valid http(s):// image URL or icon slug (e.g. di:home-assistant, si:caddy, lucide:shield).',
      },
      { status: 400 }
    );
  }

  const system = saveSiteIcon({
    icon: trimmed,
    mime: '',
    dataBase64: '',
  });

  return NextResponse.json({
    ok: true,
    system,
    previewUrl: previewUrlFor(system),
  });
}

export async function DELETE() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const system = resetSiteIcon();
  return NextResponse.json({
    ok: true,
    system,
    previewUrl: previewUrlFor(system),
  });
}
