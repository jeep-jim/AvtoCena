"use client";

import { useEffect, useId, useRef, useState, lazy, Suspense, type ReactNode, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, CarFront, ClipboardList, X } from "lucide-react";
import { OfferAllSpecifications } from "./OfferAllSpecifications";
import { useTapActivation } from "./useTapActivation";
import type { SourceSpecificationSnapshot } from "../../lib/catalog/source-specifications";

const PaidKoreaReportPanel = lazy(() => import("./PaidKoreaReportPanel"));

type Props = { groups: SourceSpecificationSnapshot["groups"]; title: string; mode: "desktop" | "mobile"; sourceUrl?: string; headerAside?: ReactNode; defaultOpen?: boolean; historyOfferId?: string; historyLot?: string; historyPreparedCut?: string };

export function OfferSpecificationsDisclosure({ groups, title, mode, sourceUrl, headerAside, defaultOpen = false, historyOfferId, historyLot, historyPreparedCut }: Props) {
  const [open, setOpen] = useState(defaultOpen && mode === "desktop");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyStarted, setHistoryStarted] = useState(false);
  const historyId = useId();
  const historyButton = historyOfferId ? <button type="button" aria-expanded={historyOpen} aria-controls={historyId} onClick={()=>{setHistoryStarted(true);setHistoryOpen(value=>!value);}} className="flex min-h-12 min-w-0 w-full items-center justify-between gap-2 rounded-2xl bg-[var(--ac-surface-2)] px-4 py-3 text-left text-sm font-bold text-[var(--ac-text)] outline-none focus-visible:ring-2 focus-visible:ring-red-400 xl:min-h-14" data-korea-report-trigger><span className="flex min-w-0 items-center gap-2"><ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0"/><span>История и состояние</span></span><ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${historyOpen ? "rotate-180" : ""}`}/></button> : null;
  const historyPanel = historyOfferId && historyStarted ? <div id={historyId} hidden={!historyOpen} className="min-w-0 pt-4"><Suspense fallback={<p role="status" className="p-4 text-sm">Загружаем историю и осмотр автомобиля…</p>}><PaidKoreaReportPanel key={`${historyOfferId}:${historyLot}:${historyPreparedCut}`} offerId={historyOfferId} lot={historyLot || ""} preparedCut={historyPreparedCut} active={historyOpen}/></Suspense></div> : null;
  const [dragY, setDragY] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; y: number; lastY: number; at: number } | null>(null);
  const headingId = useId();
  const tap = useTapActivation();
  const close = () => { setOpen(false); setDragY(0); drag.current = null; };

  useEffect(() => {
    if (!open || mode !== "mobile") return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const root = document.documentElement;
    const body = document.body;
    const previous = { rootOverflow: root.style.overflow, bodyOverflow: body.style.overflow, overscroll: body.style.overscrollBehavior };
    root.style.overflow = body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    dialog.showModal();
    const desktop = window.matchMedia("(min-width: 1280px)");
    const resize = () => { if (desktop.matches) close(); };
    desktop.addEventListener("change", resize);
    return () => {
      dialog.close();
      root.style.overflow = previous.rootOverflow;
      body.style.overflow = previous.bodyOverflow;
      body.style.overscrollBehavior = previous.overscroll;
      desktop.removeEventListener("change", resize);
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [open, mode]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0) || (event.target as HTMLElement).closest("button")) return;
    drag.current = { id: event.pointerId, y: event.clientY, lastY: event.clientY, at: performance.now() };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current.lastY = event.clientY;
    setDragY(Math.max(0, event.clientY - drag.current.y));
  };
  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const distance = Math.max(0, state.lastY - state.y);
    const elapsed = Math.max(1, performance.now() - state.at);
    drag.current = null;
    if (distance >= 95 || (distance >= 24 && distance / elapsed > .65)) { event.preventDefault(); event.stopPropagation(); close(); }
    else setDragY(0);
  };
  const content = <OfferAllSpecifications groups={groups} showHeading={false} sourceUrl={sourceUrl} />;

  if (mode === "desktop") return <div data-spec-desktop data-open={open} className="mt-6 hidden min-w-0 scroll-mt-20 xl:block">
    <div className={`ac-specifications-header grid gap-3 ${open ? "sticky top-[72px] z-30" : ""} ${historyOfferId ? "grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)]" : headerAside ? "grid-cols-[minmax(240px,.7fr)_minmax(0,1.3fr)]" : ""}`}>
    <button type="button" aria-expanded={open} aria-controls={headingId} onClick={()=>{ if(open && triggerRef.current && triggerRef.current.getBoundingClientRect().top < 90) triggerRef.current.parentElement?.parentElement?.scrollIntoView({block:"start"}); setOpen(!open); }} ref={triggerRef} className={`ac-specifications-trigger ${open ? "shadow-sm" : ""} flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--ac-surface-2)] px-4 py-3.5 text-sm font-bold text-[var(--ac-text)] outline-none focus-visible:ring-2 focus-visible:ring-red-400`}>
      <span className="flex items-center gap-2.5"><CarFront className="h-5 w-5 text-[var(--ac-muted)]" aria-hidden="true" />{open ? "Скрыть характеристики" : "Все характеристики"}</span>
      <ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
    {historyButton}
    {headerAside}
    </div>
    {historyPanel}
    {open ? <div id={headingId} className="col-span-full min-w-0 px-1 pb-5 pt-4">{content}</div> : null}
  </div>;

  return <>
    <button ref={triggerRef} type="button" {...tap} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
      className="ac-offer-spec-tile flex min-h-12 w-full items-center justify-between gap-3 rounded-[1.1rem] bg-[var(--ac-surface-2)] px-4 text-left text-sm font-bold text-[var(--ac-text)] outline-none transition hover:bg-[var(--ac-surface-2)] focus-visible:ring-2 focus-visible:ring-red-400 xl:hidden">
      <span className="flex items-center gap-2.5"><CarFront className="h-4 w-4 text-[var(--ac-muted)]" aria-hidden="true" />Все характеристики</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
    </button>
    {historyOfferId ? <div className="mt-3 min-w-0 xl:hidden">{historyButton}{historyPanel}</div> : null}
    {open && typeof document !== "undefined" ? createPortal(<dialog ref={dialogRef} aria-labelledby={headingId} onCancel={(event) => { event.preventDefault(); close(); }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-[var(--ac-text)] outline-none backdrop:bg-black/65 backdrop:backdrop-blur-md">
      <div className="flex h-full items-end" {...tap} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="relative flex max-h-[90dvh] w-full min-w-0 flex-col rounded-t-[30px] bg-[var(--ac-surface)] shadow-[0_-24px_80px_rgba(0,0,0,.3)] motion-safe:transition-transform motion-safe:duration-150"
          style={{ transform: `translateY(${dragY}px)`, transitionDuration: drag.current ? "0ms" : undefined }}>
          <div className="relative shrink-0 touch-none border-b border-[var(--ac-border)] px-5 pb-4 pt-5" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={() => { drag.current = null; setDragY(0); }}>
            <div className="absolute -top-8 left-1/2 flex h-8 w-24 -translate-x-1/2 items-center justify-center" aria-hidden="true"><span className="h-1.5 w-12 rounded-full bg-white/85" /></div>
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-semibold text-[#ef3340]">{title}</p><h2 id={headingId} className="mt-1 text-xl font-black">Все характеристики</h2></div>
              <button type="button" autoFocus onClick={close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ac-surface-2)] outline-none focus-visible:ring-2 focus-visible:ring-red-400" aria-label="Закрыть характеристики"><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4">{content}</div>
        </div>
      </div>
    </dialog>, document.body) : null}
  </>;
}
