import type {ReactNode} from 'react';

/** One count style and lower heading alignment for every market. */
export function MarketResultCount({children,total}:{children:ReactNode;total?:number}) {
 return <span role="status" className="ac-market-result-count inline-flex self-end items-center gap-2 text-sm font-bold tracking-normal text-[var(--ac-muted)]" data-catalog-market-count={total}>
  <span className="ac-pulse-dot ac-pulse-dot--status shrink-0" aria-hidden="true"><span/></span>
  <span>{children}</span>
 </span>;
}
