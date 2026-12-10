"use client";

import { JapanSanctionsGuide } from "./JapanSanctionsGuide";

export function JapanSanctionsCheckbox({checked, onChange}: {checked: boolean; onChange: (checked: boolean) => void}) {
  return <div className="relative" data-japan-sanctions-filter>
    <label className="ac-filter-control ac-power-limit flex min-h-13 cursor-pointer items-center gap-3 rounded-[15px] px-4 pr-12 text-sm font-black">
      <input type="checkbox" name="hideSanctioned" value="1" checked={checked} onChange={event => onChange(event.target.checked)} className="ac-unified-checkbox ac-quick-checkbox" />
      <span className="ac-power-copy min-w-0 text-[var(--ac-text)]">Скрыть санкционные</span>
    </label>
    <JapanSanctionsGuide variant="help" className="ac-power-help absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-sm font-semibold"
      description="Фильтр скрывает автомобили, отмеченные значком «Санкции». Условия и возможные исключения приведены ниже." />
  </div>;
}
