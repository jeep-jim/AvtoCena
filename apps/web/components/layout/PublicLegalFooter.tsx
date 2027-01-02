"use client";
import {MotionToggle} from "../catalog/CatalogMotion";
import {BrandMarkMono} from "../brand/BrandMarkMono";

import { AutoCalcButton } from "../autocalc/AutoCalcButton";
import { PageQrButton } from "../sharing/PageQrButton";
import { isPublicPagePath } from "../../lib/public-page-url";
import { TOPAVTO_DEALER } from "@/lib/topavto-dealer";
import Link from "next/link";
import { Bot } from "lucide-react";
import { usePathname } from "next/navigation";
import { CatalogFooterStop } from "./CatalogFooterStop";




const marketLinks = [
  { href: "/cars/china", label: "Автомобили из Китая" },
  { href: "/cars/japan", label: "Автомобили из Японии" },
  { href: "/cars/korea", label: "Автомобили из Кореи" },
  { href: "/cars/uae", label: "Автомобили из ОАЭ" },
  { href: "/cars/europe", label: "Автомобили из Европы" },
  { href: "/cars/georgia", label: "Автомобили из Грузии" },
];

const budgetLinks = [
  { href: "/results?budget=1500000", label: "Авто до 1,5 млн ₽" },
  { href: "/results?budget=2000000", label: "Авто до 2 млн ₽" },
  { href: "/results?budget=3000000", label: "Авто до 3 млн ₽" },
  { href: "/results?budget=5000000", label: "Авто до 5 млн ₽" },
];

function isPublicPath(pathname: string) {
  return isPublicPagePath(pathname);
}

function FooterLinkGroup({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-xs font-black normal-case tracking-normal text-[var(--ac-text)]">{title}</h2>
      <div className="mt-3 grid gap-2 text-sm font-semibold">
        {links.map((link) => <Link key={link.href} href={link.href} className="ac-public-footer-nav-link w-fit">{link.label}</Link>)}
      </div>
    </nav>
  );
}

export function PublicLegalFooter({partnersEnabled=false,knowledgeEnabled=false}:{partnersEnabled?:boolean;knowledgeEnabled?:boolean}) {
  const pathname = usePathname();
  const publicPath = isPublicPath(pathname || "/") && !["/partners","/knowledge","/dealers","/dealer-cabinet"].includes(pathname || "");
  const currentYear = new Date().getFullYear();

  if (!publicPath) return null;

  return (
    <>
      <footer className="ac-public-legal-footer mx-auto mt-14 w-full max-w-[1500px] px-4 pb-8 md:mt-20 md:px-8 md:pb-10">
        {pathname && /^(?:\/results|\/favorites|\/cars(?:\/(?:green|brand(?:\/[^/]+)*|(?:japan|china|korea|uae|europe|georgia)(?:\/[^/]+)*))?)\/?$/.test(pathname) ? <CatalogFooterStop key={pathname} /> : null}
        <div className="ac-public-footer-navigation grid gap-8 py-7 sm:grid-cols-2 lg:grid-cols-[minmax(290px,1.25fr)_1fr_1fr_1fr] lg:gap-10 lg:py-9">
          <div className="max-w-md">
            <Link href="/" className="inline-flex items-baseline text-xl font-black tracking-[-0.03em]"><span className="text-red-500">Авто</span><span className="text-[var(--ac-text)]">Цена</span></Link>
            <p className="mt-3 text-sm font-medium leading-6">Подбор и расчёт автомобилей под ключ из Японии, Китая, Кореи, ОАЭ, Европы и Грузии.</p>

            <div aria-label="Инструменты АвтоЦены" className="ac-public-footer-tools mt-4 grid grid-cols-2 gap-2 [&>button]:justify-center [&>button]:rounded-xl [&>button]:border [&>button]:border-[var(--ac-border)] [&>button]:px-2 [&>button]:whitespace-nowrap [&>button]:text-xs sm:[&>button]:text-sm [&>button:hover]:bg-[var(--ac-surface-2)]">
              <PageQrButton key={pathname} />
              <MotionToggle/>
              {!/^\/(crm|partner|login|account)(\/|$)/.test(pathname||'') && (
                <button type="button" className="ac-footer-autobot min-h-11 gap-2" aria-label="Открыть АвтоБота" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new CustomEvent('autobot-open',{detail:{fromFooter:true}}))}>
                  <Bot size={18} className="shrink-0" aria-hidden="true" />
                  АвтоБот
                </button>
              )}
              <span className="ac-footer-global-calculator"><AutoCalcButton /></span>
              <Link href="/" className="ac-footer-dealer-home"><BrandMarkMono/><span><span className="ac-footer-dealer-attribution">Работает на АвтоЦене</span><span className="ac-footer-dealer-label">АвтоЦена</span></span></Link>
            </div>


          </div>

          <FooterLinkGroup title="По странам" links={marketLinks} />
          <FooterLinkGroup title="По бюджету" links={budgetLinks} />
          <FooterLinkGroup title="Разделы" links={[
            { href: "/", label: "Главная" },
            { href: "/cars", label: "Каталог автомобилей" },
            { href: "/favorites", label: "Избранные автомобили" },
            { href: "/cars/autocatalog", label: "Автокаталог" },
            { href: "/blog", label: "Автоблог" },
            ...(partnersEnabled?[{href:"/partners",label:"Партнёрам"}]:[]),
            ...(knowledgeEnabled?[{href:"/knowledge",label:"База знаний"}]:[]),
          ]} />
        </div>

        <section data-nosnippet="" aria-label="Реквизиты дилера TOP AVTO" className="ac-public-footer-operator mb-5 grid gap-4 border-t border-[var(--ac-border)] pt-5 text-sm lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-8">
          <div className="flex items-center gap-10"><div><p className="font-bold"><Link href="/login" prefetch={false} style={{ color: "inherit", textDecoration: "none", cursor: "text" }}>Дилер</Link>{TOPAVTO_DEALER.label.slice("Дилер".length)} — <a href="/dealers/dealer_topavto" className="underline underline-offset-4">{TOPAVTO_DEALER.name}</a></p><p className="mt-1 text-xs text-[var(--ac-muted)]">Подбор автомобиля, сопровождение покупки и организация доставки.</p></div></div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--ac-muted)] lg:flex-col lg:items-end"><span>ИНН {TOPAVTO_DEALER.inn}</span><span>ОГРНИП {TOPAVTO_DEALER.ogrnip}</span></div>
        </section>

        <div data-nosnippet="" className="ac-public-legal-footer-line grid gap-3 pt-5 text-xs font-semibold leading-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-x-6">
          <p className="lg:col-span-2">Цены и расчёты в каталоге предварительные. Наличие автомобиля, итоговая стоимость и условия доставки согласовываются перед заключением договора.</p>
          <span className="whitespace-nowrap">© {currentYear} АвтоЦена</span>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 lg:justify-end" aria-label="Правовая информация">
            <Link href="/cookies" className="ac-public-legal-link">Файлы cookie</Link>
            <Link href="/privacy" className="ac-public-legal-link font-bold">Политика конфиденциальности</Link>
            <Link href="/terms" className="ac-public-legal-link">Правила использования сервиса</Link>
            <Link href="/consent" className="ac-public-legal-link">Согласие</Link>
            <Link href="/requisites" className="ac-public-legal-link">Реквизиты ИП</Link>
          </nav>
        </div>
      </footer>

      <style>{`
.ac-public-legal-footer-line .ac-public-legal-link{text-decoration:underline;text-underline-offset:4px}
.ac-public-footer-tools>.ac-footer-autobot{grid-column:1/-1;order:1;display:flex;align-items:center;justify-content:center;min-height:44px;color:var(--ac-text);font-weight:700}
.ac-footer-global-calculator{display:contents}.ac-footer-global-calculator>button{justify-content:center;border:1px solid var(--ac-border);border-radius:12px;padding:0 8px;white-space:nowrap;font-size:12px}.ac-footer-global-calculator>button:hover{background:var(--ac-surface-2)}@media(min-width:640px){.ac-footer-global-calculator>button{font-size:14px}}.ac-footer-dealer-home{display:none!important}
body:has([data-dealer-context]) .ac-footer-global-calculator,body:has(.dealer-profile) .ac-footer-global-calculator{display:none!important}
body:has([data-dealer-context]) .ac-footer-dealer-home,body:has(.dealer-profile) .ac-footer-dealer-home{display:flex!important;align-items:center;justify-content:center;gap:8px;border:1px solid var(--ac-border);border-radius:12px;min-height:44px;padding:8px;font-size:12px;font-weight:700}
body:has([data-dealer-context]) .ac-public-legal-footer,body:has(.dealer-profile) .ac-public-legal-footer{color:var(--ac-muted)}
body:has([data-dealer-context]) .ac-footer-dealer-home,body:has(.dealer-profile) .ac-footer-dealer-home{color:var(--ac-text)}
.ac-footer-dealer-attribution{display:none}
.ac-footer-dealer-home:disabled{opacity:.5;cursor:not-allowed}
body:has([data-dealer-context]) .ac-public-footer-navigation,body:has(.dealer-profile) .ac-public-footer-navigation{display:block;padding:0!important}
body:has([data-dealer-context]) .ac-public-footer-navigation>div,body:has(.dealer-profile) .ac-public-footer-navigation>div{max-width:none}
body:has([data-dealer-context]) .ac-public-footer-tools,body:has(.dealer-profile) .ac-public-footer-tools{margin:0!important;max-width:380px;padding:12px 0!important}
body:has([data-dealer-context]) .ac-public-legal-footer,body:has(.dealer-profile) .ac-public-legal-footer{margin-top:0!important}
body:has([data-dealer-context]) .ac-public-legal-footer-line,body:has(.dealer-profile) .ac-public-legal-footer-line{border-top:1px solid var(--ac-border);margin-top:8px;padding-top:16px}
@media(min-width:640px){body:has([data-dealer-context]) .ac-public-footer-tools,body:has(.dealer-profile) .ac-public-footer-tools{max-width:590px;grid-template-columns:repeat(3,minmax(0,1fr))}body:has([data-dealer-context]) .ac-footer-autobot,body:has(.dealer-profile) .ac-footer-autobot{grid-column:auto;order:0}}
@media(min-width:1024px){body:has([data-dealer-context]) .ac-public-legal-footer-line,body:has(.dealer-profile) .ac-public-legal-footer-line{grid-template-columns:1fr;gap:12px}body:has([data-dealer-context]) .ac-public-legal-footer-line>p,body:has(.dealer-profile) .ac-public-legal-footer-line>p{grid-column:auto;max-width:850px}body:has([data-dealer-context]) .ac-public-legal-footer-line nav,body:has(.dealer-profile) .ac-public-legal-footer-line nav{justify-content:flex-start}}
`}</style>
    </>
  );
}
