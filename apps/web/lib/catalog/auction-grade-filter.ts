import { auctionGradeLabel } from "./japan-export-restriction";

/** Keep picker choices and the bounded AJ selection contract in one place. */
export const AUCTION_GRADE_VALUES = ["S", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2", "1", "0", "R", "RA", "RB", "***", "**", "*", "A", "B", "C", "D", "E", "F", "0.5", "1.5", "2.5", "6.5", "7", "8", "9", "10"] as const;

// A pipe separates selections; commas remain valid decimal separators in old links.
export function auctionGradeSelections(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return [...new Set(value.split("|").map(auctionGradeLabel).filter((grade): grade is string => Boolean(grade)))];
}

export function matchesAuctionGrades(grade: unknown, selection?: string): boolean {
  if (!selection) return true;
  const normalized = auctionGradeLabel(grade);
  return Boolean(normalized && auctionGradeSelections(selection).includes(normalized));
}
