'use client';

import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {COOKIE_NOTICE_KEY, createCookieNoticeAcknowledgement} from '@/lib/cookie-notice';
import {isPublicPagePath} from '@/lib/public-page-url';
import {PUBLIC_HEADER_LAYOUT_EVENT} from '@/components/layout/public-header-layout';

const acknowledgement = createCookieNoticeAcknowledgement();
const browserStorage = () => window.localStorage;

export function CookieNotice() {
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const notice = useRef<HTMLDivElement>(null);
  const shown = visible && isPublicPagePath(pathname) && !pathname.startsWith('/privacy/request');

  useEffect(() => {
    const sync = () => setVisible(!acknowledgement.isAcknowledged(browserStorage));
    const onStorage = (event: StorageEvent) => {
      if (event.key !== COOKIE_NOTICE_KEY && event.key !== null) return;
      acknowledgement.forgetMemory();
      sync();
    };
    sync();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [pathname]);

  useLayoutEffect(() => {
    const node = notice.current;
    if (!shown || !node) return;
    const root = document.documentElement;
    const measure = () => {
      const height = window.matchMedia('(max-width:767px)').matches
        ? `${Math.ceil(node.getBoundingClientRect().height)}px` : '0px';
      if (root.style.getPropertyValue('--ac-cookie-notice-height') === height) return;
      root.style.setProperty('--ac-cookie-notice-height', height);
      window.dispatchEvent(new Event(PUBLIC_HEADER_LAYOUT_EVENT));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      root.style.removeProperty('--ac-cookie-notice-height');
      window.dispatchEvent(new Event(PUBLIC_HEADER_LAYOUT_EVENT));
    };
  }, [shown]);

  if (!shown) return null;
  return <>
    <div className="ac-cookie-notice-space" data-cookie-notice-spacer aria-hidden="true"/>
    {createPortal(<div ref={notice} data-nosnippet="" role="region" aria-label="Файлы cookie" className="ac-cookie-notice">
      <div className="ac-cookie-notice-row">
        <span className="ac-cookie-notice-icon" aria-hidden="true">🛸</span>
        <p>Используем необходимые cookie и хранилище браузера для работы сайта и сохранения ваших настроек. <Link href="/cookies" prefetch={false}>Подробнее о cookie</Link></p>
        <button type="button" className="ac-cookie-notice-accept" onClick={() => {
          acknowledgement.acknowledge(browserStorage);
          setVisible(false);
        }}>Хорошо</button>
      </div>
      <style>{`
.ac-cookie-notice-space{height:var(--ac-cookie-notice-height,0px);flex:none;overflow-anchor:none}
html body .ac-public-header{top:var(--ac-cookie-notice-height,0px)!important}
.ac-cookie-notice{position:fixed;z-index:5001;left:0;right:0;top:0;box-sizing:border-box;max-height:calc(100dvh - 80px - env(safe-area-inset-bottom));overflow-y:auto;overscroll-behavior:contain;padding:calc(10px + env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 10px max(12px,env(safe-area-inset-left));border-bottom:1px solid var(--ac-border);background:var(--ac-surface,#fff);color:var(--ac-text,#202633);font-size:12px;line-height:1.4}
.ac-cookie-notice-row{max-width:1120px;margin-left:auto;margin-right:auto;display:flex;align-items:center;gap:12px}
.ac-cookie-notice-icon{flex-shrink:0;font-size:24px;line-height:1}
.ac-cookie-notice p{margin:0;flex:1;min-width:0}
.ac-cookie-notice a{text-decoration:underline}
.ac-cookie-notice button{font:inherit;cursor:pointer}
.ac-cookie-notice-accept{flex-shrink:0;min-height:40px;padding:8px 16px;border:0;border-radius:12px;background:#83e05b;color:#142410;font-weight:700!important}
.ac-cookie-notice :is(button,a):focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(max-width:767px){
html body .ac-ency-page .ac-ency-filter-dock{top:calc(var(--ency-header-height,68px) + var(--ac-cookie-notice-height,0px))!important}
html body .ac-ency-page .ac-brand-sidebar{top:calc(var(--ency-header-height,68px) + var(--ency-filter-height,150px) + 16px + var(--ac-cookie-notice-height,0px));max-height:calc(100dvh - var(--ency-header-height,68px) - var(--ency-filter-height,150px) - 32px - var(--ac-cookie-notice-height,0px))}
html body .ac-ency-page .ac-directory-browser{scroll-margin-top:calc(var(--ency-header-height,68px) + var(--ency-filter-height,150px) + 16px + var(--ac-cookie-notice-height,0px))}
}
@media(min-width:768px){.ac-cookie-notice{z-index:65;left:12px;right:auto;top:auto;bottom:12px;width:560px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);border:1px solid var(--ac-border);border-radius:16px;padding:12px}}
      `}</style>
    </div>, document.body)}
  </>;
}
