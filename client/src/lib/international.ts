import { useEffect, useState } from "react";

/* ---------------- Currency ---------------- */

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "AED" | "AUD" | "CAD" | "SGD" | "JPY" | "CHF";

export const CURRENCIES: { code: CurrencyCode; symbol: string; label: string; locale: string }[] = [
  { code: "INR", symbol: "₹", label: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", label: "US Dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", label: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", label: "British Pound", locale: "en-GB" },
  { code: "AED", symbol: "د.إ", label: "UAE Dirham", locale: "en-AE" },
  { code: "AUD", symbol: "A$", label: "Australian Dollar", locale: "en-AU" },
  { code: "CAD", symbol: "C$", label: "Canadian Dollar", locale: "en-CA" },
  { code: "SGD", symbol: "S$", label: "Singapore Dollar", locale: "en-SG" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen", locale: "ja-JP" },
  { code: "CHF", symbol: "CHF ", label: "Swiss Franc", locale: "de-CH" },
];

export const DEFAULT_CURRENCY: CurrencyCode = "INR";
const STORAGE_KEY = "luxe-currency";

/** Fallback rates (per 1 INR) used when live rates are unavailable. */
const FALLBACK_RATES: Record<CurrencyCode, number> = {
  INR: 1, USD: 0.0119, EUR: 0.011, GBP: 0.0094, AED: 0.0437,
  AUD: 0.0183, CAD: 0.0166, SGD: 0.0153, JPY: 1.78, CHF: 0.0105,
};

let cachedRates: Record<CurrencyCode, number> | null = null;
let ratesPromise: Promise<Record<CurrencyCode, number>> | null = null;

export function fetchRates(): Promise<Record<CurrencyCode, number>> {
  if (cachedRates) return Promise.resolve(cachedRates);
  if (ratesPromise) return ratesPromise;
  ratesPromise = fetch("https://open.er-api.com/v6/latest/INR", { signal: AbortSignal.timeout(6000) })
    .then(async (res) => {
      if (!res.ok) throw new Error(`rates ${res.status}`);
      const json = (await res.json()) as { rates?: Record<string, number> };
      if (!json.rates) throw new Error("no rates");
      const out = { ...FALLBACK_RATES } as Record<CurrencyCode, number>;
      for (const c of CURRENCIES) {
        const v = json.rates[c.code];
        if (typeof v === "number" && v > 0) out[c.code] = v;
      }
      cachedRates = out;
      return out;
    })
    .catch(() => {
      cachedRates = { ...FALLBACK_RATES };
      return cachedRates;
    });
  return ratesPromise;
}

export function convertPrice(amount: number, from: string, to: CurrencyCode, rates: Record<CurrencyCode, number>): number {
  const fromRate = rates[from.toUpperCase() as CurrencyCode] ?? FALLBACK_RATES[from.toUpperCase() as CurrencyCode] ?? 1;
  const toRate = rates[to] ?? FALLBACK_RATES[to];
  if (!fromRate || !toRate) return amount;
  return (amount / fromRate) * toRate;
}

export function formatConvertedPrice(amount: number | null | undefined, fromCurrency: string, display: CurrencyCode, rates: Record<CurrencyCode, number>): string {
  if (amount == null) return "Price on consultation";
  const meta = CURRENCIES.find((c) => c.code === display) ?? CURRENCIES[0];
  const converted = convertPrice(Number(amount), fromCurrency, display, rates);
  const value = display === "JPY" ? Math.round(converted) : Math.round(converted);
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: "currency", currency: display, maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${meta.symbol}${value.toLocaleString(meta.locale)}`;
  }
}

export function useCurrency() {
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as CurrencyCode | null;
      if (saved && CURRENCIES.some((c) => c.code === saved)) return saved;
    } catch { /* storage unavailable */ }
    return DEFAULT_CURRENCY;
  });
  const [rates, setRates] = useState<Record<CurrencyCode, number>>({ ...FALLBACK_RATES });

  useEffect(() => {
    let alive = true;
    fetchRates().then((r) => { if (alive) setRates(r); });
    return () => { alive = false; };
  }, []);

  const setCurrency = (code: CurrencyCode) => {
    setCurrencyState(code);
    try { localStorage.setItem(STORAGE_KEY, code); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("luxe-currency-change", { detail: code }));
  };

  useEffect(() => {
    const handler = (e: Event) => setCurrencyState((e as CustomEvent<CurrencyCode>).detail);
    window.addEventListener("luxe-currency-change", handler);
    return () => window.removeEventListener("luxe-currency-change", handler);
  }, []);

  return { currency, setCurrency, rates };
}

/** Convenience: formatted price in the visitor's selected currency. */
export function useDisplayPrice(amount: number | null | undefined, fromCurrency: string | undefined): string {
  const { currency, rates } = useCurrency();
  return formatConvertedPrice(amount, fromCurrency ?? "INR", currency, rates);
}

/* ---------------- Phone (international) ---------------- */

export type Country = { name: string; dial: string; flag: string; placeholder: string };

export const COUNTRIES: Country[] = [
  { name: "India", dial: "+91", flag: "🇮🇳", placeholder: "98765 43210" },
  { name: "United States", dial: "+1", flag: "🇺🇸", placeholder: "201 555 0123" },
  { name: "United Kingdom", dial: "+44", flag: "🇬🇧", placeholder: "20 7946 0958" },
  { name: "United Arab Emirates", dial: "+971", flag: "🇦🇪", placeholder: "50 123 4567" },
  { name: "Australia", dial: "+61", flag: "🇦🇺", placeholder: "412 345 678" },
  { name: "Canada", dial: "+1", flag: "🇨🇦", placeholder: "416 555 0123" },
  { name: "Singapore", dial: "+65", flag: "🇸🇬", placeholder: "9123 4567" },
  { name: "Germany", dial: "+49", flag: "🇩🇪", placeholder: "1512 3456789" },
  { name: "France", dial: "+33", flag: "🇫🇷", placeholder: "6 12 34 56 78" },
  { name: "Japan", dial: "+81", flag: "🇯🇵", placeholder: "90 1234 5678" },
  { name: "Switzerland", dial: "+41", flag: "🇨🇭", placeholder: "79 123 45 67" },
  { name: "Other", dial: "", flag: "🌍", placeholder: "Full number with country code" },
];

export function detectCountryFromNumber(raw: string): Country {
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (!cleaned.startsWith("+")) return COUNTRIES[0];
  const sorted = [...COUNTRIES].filter((c) => c.dial).sort((a, b) => b.dial.length - a.dial.length);
  return sorted.find((c) => cleaned.startsWith(c.dial)) ?? COUNTRIES[COUNTRIES.length - 1];
}

export function formatPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return "";
  const country = detectCountryFromNumber(raw);
  const digits = raw.replace(/\D/g, "");
  if (!country.dial) return raw.trim();
  const dialDigits = country.dial.replace("+", "");
  const national = digits.startsWith(dialDigits) ? digits.slice(dialDigits.length) : digits;
  const grouped = national.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
  return grouped ? `${country.dial} ${grouped}` : country.dial;
}

export function toE164(dial: string, national: string): string {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  if (!dial) return national.trim();
  if (!digits) return dial;
  return `${dial}${digits}`;
}

export function isValidPhone(dial: string, national: string): boolean {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return false;
  if (!dial) return digits.length >= 7 && digits.length <= 15;
  return digits.length >= 6 && digits.length <= 14;
}

export function splitStoredPhone(raw: string | null | undefined): { country: Country; national: string } {
  if (!raw) return { country: COUNTRIES[0], national: "" };
  const country = detectCountryFromNumber(raw);
  const digits = raw.replace(/\D/g, "");
  const dialDigits = country.dial.replace("+", "");
  const national = country.dial && digits.startsWith(dialDigits) ? digits.slice(dialDigits.length) : digits;
  return { country, national };
}
