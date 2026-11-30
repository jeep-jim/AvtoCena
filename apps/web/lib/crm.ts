export const LEAD_STATUSES = [
  "new",
  "assigned",
  "contacted",
  "qualified",
  "selection",
  "deferred",
  "offer_sent",
  "negotiation",
  "contract_sent",
  "contract_signed",
  "paid",
  "in_progress",
  "delivered",
  "completed",
  "rejected",
  "spam",
  "duplicate"
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Новая",
  assigned: "Назначена",
  contacted: "Первичный контакт",
  qualified: "Квалифицированный лид",
  selection: "Подбор автомобиля",
  deferred: "Отложенный спрос",
  offer_sent: "Предложение отправлено",
  negotiation: "Переговоры",
  contract_sent: "Договор отправлен",
  contract_signed: "Договор подписан",
  paid: "Оплата получена",
  in_progress: "В работе",
  delivered: "Автомобиль доставлен",
  completed: "Завершена",
  rejected: "Отказ",
  spam: "Спам",
  duplicate: "Дубль"
};

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string" && LEAD_STATUSES.includes(value as LeadStatus);
}

export function leadStatusLabel(value?: string | null) {
  return isLeadStatus(value) ? LEAD_STATUS_LABELS[value] : value || LEAD_STATUS_LABELS.new;
}

export const LEAD_STATUS_STAGES: Record<string, {name: string; marker: string; tone: string}> = {
  qualified: {name: 'Квалифицированный лид', marker: '🟢', tone: 'qualified'},
  contract_signed: {name: 'Договор / оплата', marker: '🔵', tone: 'contract'},
  paid: {name: 'Договор / оплата', marker: '🔵', tone: 'contract'},
  spam: {name: 'Спам', marker: '🔴', tone: 'spam'},
};
export function leadStatusStage(status?: string | null) {
  return status && Object.hasOwn(LEAD_STATUS_STAGES, status) ? LEAD_STATUS_STAGES[status] : undefined;
}
export function leadStatusOptionLabel(status: string) {
  const stage = leadStatusStage(status);
  return `${stage ? stage.marker + ' ' : ''}${leadStatusLabel(status)}`;
}
