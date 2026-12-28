"use client";
import {spacedPrice} from "../../lib/catalog/filter-display";
import {PhoneInput} from "@/components/leads/PhoneInput";
import {normalizeRuPhone} from "@/lib/ru-phone";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function ClientCreateForm({apiBase="/api/crm/clients",clientBase="/crm/clients"}:{apiBase?:string;clientBase?:string}={}) {
  const router = useRouter();
  const operationIdRef = useRef<string>(crypto.randomUUID());
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [createdClientId, setCreatedClientId] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    fio: "",
    phone: "+7",
    telegram: "", max: "",
    city: "",
    car: "",
    budgetRub: "",
    comment: ""
  });

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSent(false);

    if (!form.fio.trim() && !normalizeRuPhone(form.phone) && !form.telegram.trim() && !form.max.trim()) {
      setError("Укажите ФИО, телефон, Telegram или MAX клиента.");
      return;
    }

    if (form.phone !== "+7" && form.phone && !normalizeRuPhone(form.phone)) {setError("Проверьте телефон: нужно 10 цифр после +7.");return;}
    setLoading(true);

    try {
      const response = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, phone: normalizeRuPhone(form.phone), operationId: operationIdRef.current })
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.error === "storage_write_failed" ? "storage_write_failed" : "client_create_error");
      }

      const payload = await response.json();
      setCreatedClientId(payload.client.id);
      setSent(true);
      setForm({ fio: "", phone: "+7", telegram: "", max: "", city: "", car: "", budgetRub: "", comment: "" });
      operationIdRef.current = crypto.randomUUID();
      router.refresh();
    } catch (error) {
      setError(error instanceof Error && error.message === "storage_write_failed" ? "Не получилось сохранить клиента в production-хранилище. Запись не подтверждена, попробуйте ещё раз или обратитесь к администратору." : "Не получилось добавить клиента. Проверьте авторизацию и доступность CRM.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="crm-client-form glass rounded-[2rem] p-5 md:p-6">
      <div className="text-sm font-black normal-case tracking-normal text-red-300">Новый клиент</div>
      <h2 className="mt-2 text-3xl font-black tracking-[-0.04em]">Добавить в CRM</h2>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <input value={form.fio} onChange={(event) => update("fio", event.target.value)} placeholder="ФИО клиента" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold col-span-2" />
        <div className="crm-contact-row col-span-2"><PhoneInput className="min-w-0" value={form.phone} onChange={value => update("phone", value)} />
        <input value={form.telegram} onChange={(event) => update("telegram", event.target.value)} placeholder="Telegram" aria-label="Telegram" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold" /><input aria-label="MAX" value={form.max} onChange={e=>update("max",e.target.value)} placeholder="MAX" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold" /></div>
        <input value={form.city} onChange={(event) => update("city", event.target.value)} placeholder="Город" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold" />
        <input value={spacedPrice(form.budgetRub)} onChange={(event) => update("budgetRub", event.target.value.replace(/[^0-9]/g, ""))} placeholder="Бюджет, ₽" inputMode="numeric" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold" />
        <input value={form.car} onChange={(event) => update("car", event.target.value)} placeholder="Интересующий автомобиль" className="soft-input rounded-2xl px-4 py-4 text-sm font-bold col-span-2" />
        <textarea value={form.comment} onChange={(event) => update("comment", event.target.value)} placeholder="Комментарий" rows={4} className="soft-input resize-none rounded-2xl px-4 py-4 text-sm font-bold col-span-2" />
      </div>

      {error && <div className="crm-error mt-4 rounded-2xl bg-red-500/15 px-4 py-3 text-sm font-bold text-red-100">{error}</div>}
      {sent && <div className="crm-success mt-4 rounded-2xl bg-green-500/15 px-4 py-3 text-sm font-bold text-green-100">Клиент добавлен в базу. <a className="mt-2 block underline" href={`${clientBase}/${encodeURIComponent(createdClientId)}`}>Открыть карточку и прикрепить документы →</a></div>}

      <button disabled={loading} className="avto-button mt-5 w-full rounded-2xl px-5 py-4 font-black disabled:cursor-not-allowed disabled:opacity-60">
        {loading ? "Сохраняем..." : "Добавить клиента"}
      </button>
    </form>
  );
}
