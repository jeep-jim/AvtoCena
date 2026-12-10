"use client";

import { useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { ChevronRight, Search } from "lucide-react";
import { PublicSheet } from "../ui/PublicSheet";
import { useTapActivation } from "./useTapActivation";
import { BrandLogoVisual } from "./BrandLogoRail";
import { JAPAN_EXPORT_RULE_URL } from "../../lib/catalog/japan-export-restriction";
import { JAPAN_EXPORT_FAQ_URL, JAPAN_MHV_CUSTOMS_URL, japanMildHybridReference, japanMildHybridReferenceNotes, type JapanMildHybridReferenceRow } from "../../lib/catalog/japan-sanctions-reference";

const searchKey = (value: string) => value.toLocaleLowerCase("ru-RU").replace(/[\s\-–]+/g, "");

function JapanSanctionsSheet({description, onClose}: {description: string; onClose: () => void}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const key = searchKey(query);
    const rows = key ? japanMildHybridReference.filter(row => searchKey([row.brand, row.model, ...row.bodyCodes].join(" ")).includes(key)) : japanMildHybridReference;
    const result: {brand: string; rows: JapanMildHybridReferenceRow[]}[] = [];
    for (const row of rows) {
      const group = result.at(-1);
      if (group?.brand === row.brand) group.rows.push(row);
      else result.push({brand: row.brand, rows: [row]});
    }
    return result;
  }, [query]);
  return <PublicSheet title="Санкции и исключения" onClose={onClose} maxWidth={760} className="ac-japan-sanctions-sheet">
    <div className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4 sm:px-5">
      <p className="rounded-2xl bg-[var(--ac-surface-2)] p-4 text-sm leading-6" data-sanctions-description>{description}</p>
      <div className="mt-5">
        <h3 className="text-lg font-bold">Справочная таблица Mild Hybrid</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--ac-muted)]">Для некоторых версий исключения зависят от конструкции гибридной системы. Совпадение кода кузова не подтверждает разрешение на экспорт: нужно проверить комплектацию, двигатель и документы автомобиля.</p>
        <label className="mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-[var(--ac-border)] bg-[var(--ac-surface-2)] px-3">
          <Search aria-hidden="true" size={18} className="shrink-0 text-[var(--ac-muted)]" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="Поиск марки, модели или кода кузова" placeholder="Марка, модель или кузов" className="min-w-0 flex-1 bg-transparent py-3 text-base text-[var(--ac-text)] outline-none placeholder:text-[var(--ac-muted)]" />
        </label>
      </div>
      <table className="mt-4 w-full table-fixed border-collapse text-left text-sm leading-5" data-sanctions-reference>
        <caption className="sr-only">Модели и коды кузова из предоставленной справочной таблицы MHV</caption>
        <colgroup><col style={{width: "24%"}}/><col style={{width: "31%"}}/><col style={{width: "45%"}}/></colgroup>
        <thead><tr className="border-b border-[var(--ac-border)] text-[var(--ac-muted)]"><th scope="col" className="py-3 pr-2 font-semibold">Марка</th><th scope="col" className="py-3 pr-2 font-semibold">Модель</th><th scope="col" className="py-3 font-semibold">Кузов</th></tr></thead>
        <tbody>{groups.map(group => group.rows.map((row, index) => <tr key={[row.brand, row.model, ...row.bodyCodes].join(":")} className="border-b border-[var(--ac-border)]">
          {index === 0 ? <th scope="rowgroup" rowSpan={group.rows.length} className="py-3 pr-3 align-top font-semibold [overflow-wrap:anywhere]">
            <div className="flex w-full flex-col items-center gap-1.5" data-sanctions-brand>
              <BrandLogoVisual brand={row.brand} className="!h-8 !w-full max-w-[64px]" />
              <span className="text-center text-[10px] font-semibold leading-tight text-[var(--ac-muted)] sm:text-[11px]" data-sanctions-brand-name>{row.brand}</span>
            </div>
          </th> : null}
          <td className="py-3 pr-2 align-top [overflow-wrap:anywhere]">{row.model}</td>
          <td className="py-3 align-top font-medium [overflow-wrap:anywhere]">{row.bodyCodes.map((code, codeIndex) => <span key={code} className="mr-1.5 inline-block">{code}{codeIndex < row.bodyCodes.length - 1 ? "," : ""}</span>)}</td>
        </tr>))}</tbody>
      </table>
      {groups.length === 0 ? <p role="status" className="py-6 text-sm text-[var(--ac-muted)]">Совпадений в таблице нет. Проверьте написание марки, модели или кузова.</p> : null}
      <p className="mt-3 text-xs leading-5 text-[var(--ac-muted)]">Таблица предоставлена для справки; её составитель и дата не указаны. Она не является разрешением на экспорт.</p>
      <details className="mt-4 rounded-2xl border border-[var(--ac-border)] px-4">
        <summary className="cursor-pointer py-3 text-sm font-semibold">Примечания к исходной таблице</summary>
        <div className="space-y-2 pb-4 text-sm leading-6 text-[var(--ac-muted)]">{japanMildHybridReferenceNotes.map(note => <p key={note}>{note}</p>)}<p>Проверьте указанные в таблице условия по документам конкретного автомобиля.</p></div>
      </details>
      <div className="mt-4 space-y-2 text-sm leading-6 text-[var(--ac-muted)]">
        <p>Стоимость в карточке не подтверждает возможность поставки. Допустимость экспорта и условия доставки уточняются до покупки.</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2"><a href={JAPAN_EXPORT_RULE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Ограничения METI</a><a href={JAPAN_EXPORT_FAQ_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Правила экспорта</a><a href={JAPAN_MHV_CUSTOMS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Классификация гибридов</a></div>
      </div>
    </div>
  </PublicSheet>;
}

export function JapanSanctionsGuide({description, className = "", variant = "badge"}: {description: string; className?: string; variant?: "badge" | "detail" | "help"}) {
  const [open, setOpen] = useState(false);
  const tap = useTapActivation();
  const stopParentKeys = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
  };
  const show = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(true);
  };
  if (!description) return null;
  return <span className="contents" onKeyDown={stopParentKeys} onFocus={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}>
    <button type="button" {...tap} onClick={show} aria-label="Санкции: условия и исключения" aria-haspopup="dialog" aria-expanded={open} data-japan-sanctions-trigger={variant} data-no-route-loader="true"
      className={variant === "detail" ? "mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl bg-[var(--ac-surface-2)] px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#ff353d]" : `${className} cursor-pointer ${variant === "badge" ? "text-white" : ""} outline-none focus-visible:ring-2 focus-visible:ring-[#ff353d] focus-visible:ring-offset-2`}
      style={{touchAction: "manipulation"}}>
      {variant === "detail" ? <><span className="ac-japan-badge shrink-0 rounded-md bg-[#be3545] px-2 py-1 text-xs font-bold leading-none text-white">Санкции</span><span className="min-w-0 flex-1 text-sm font-medium text-[var(--ac-muted)]">Условия и исключения</span><ChevronRight aria-hidden="true" size={18} className="shrink-0 text-[var(--ac-muted)]" /></> : variant === "help" ? "?" : "Санкции"}
    </button>
    {open ? <JapanSanctionsSheet description={description} onClose={() => setOpen(false)} /> : null}
  </span>;
}
