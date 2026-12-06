import { NextResponse } from 'next/server';
import { getSiteIconData } from '@/lib/db';
import { resolveIconUrl } from '@/lib/icons';

export const dynamic = 'force-dynamic';

const DEFAULT_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" rx="8" fill="#18181b" stroke="#3f3f46" stroke-width="1.5"/>
  <path d="M11 14V11.5C11 8.73858 13.2386 6.5 16 6.5C18.7614 6.5 21 8.73858 21 11.5V14" stroke="#e4e4e7" stroke-width="2" stroke-linecap="round"/>
  <rect x="8.5" y="14" width="15" height="11.5" rx="3" fill="#27272a" stroke="#e4e4e7" stroke-width="1.8"/>
  <circle cx="16" cy="19.25" r="1.5" fill="#e4e4e7"/>
  <path d="M16 20.5V22.5" stroke="#e4e4e7" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

export async function GET(request) {
  const url = new URL(request.url);
  const versionParam = url.searchParams.get('v');
  const cacheControl = versionParam
    ? 'public, max-age=86400'
    : 'no-cache, max-age=0, must-revalidate';

  let siteIcon = { icon: '', mime: '', dataBase64: '' };
  try {
    siteIcon = getSiteIconData();
  } catch {
    // Serve default SVG if database is unavailable
  }

  if (siteIcon.icon === 'upload' && siteIcon.dataBase64) {
    try {
      const buf = Buffer.from(siteIcon.dataBase64, 'base64');
      if (buf.length > 0) {
        const mime = siteIcon.mime || 'image/png';
        const headers = {
          'content-type': mime,
          'x-content-type-options': 'nosniff',
          'cache-control': cacheControl,
        };
        if (mime === 'image/svg+xml') {
          headers['content-security-policy'] = SVG_CSP;
        }
        return new Response(buf, { status: 200, headers });
      }
    } catch {
      // Fall through to default icon
    }
  } else if (siteIcon.icon) {
    const resolved = resolveIconUrl(siteIcon.icon);
    if (resolved.startsWith('/api/icon/')) {
      return NextResponse.redirect(new URL(resolved, request.url), {
        status: 307,
        headers: { 'cache-control': cacheControl },
      });
    }
    if (resolved.startsWith('https://') || resolved.startsWith('http://')) {
      return NextResponse.redirect(resolved, {
        status: 307,
        headers: { 'cache-control': cacheControl },
      });
    }
  }

  return new Response(DEFAULT_FAVICON_SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml',
      'content-security-policy': SVG_CSP,
      'x-content-type-options': 'nosniff',
      'cache-control': cacheControl,
    },
  });
}
