'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders modals and slide-over drawers directly into `document.body` so
 * `position: fixed; inset: 0` always spans the full viewport regardless of
 * parent scroll containers, overflow clipping, or CSS animation transforms.
 */
export default function PortalOverlay({ children }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(children, document.body);
}
