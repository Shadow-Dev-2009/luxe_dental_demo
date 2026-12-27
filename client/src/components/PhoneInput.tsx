import { useEffect, useState } from "react";
import { COUNTRIES, detectCountryFromNumber, splitStoredPhone, toE164, type Country } from "@/lib/international";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * International phone input: country-code dropdown + national number.
 * Controlled via onChange with the full E.164-style value (e.g. +919876543210).
 */
export default function PhoneInput({
  id, value, onChange, placeholder,
}: {
  id?: string;
  value: string;
  onChange: (e164: string) => void;
  placeholder?: string;
}) {
  const initial = splitStoredPhone(value);
  const [country, setCountry] = useState<Country>(initial.country);
  const [national, setNational] = useState(initial.national);

  // Sync when the parent value changes externally (e.g. profile prefill).
  useEffect(() => {
    const parsed = splitStoredPhone(value);
    const currentE164 = toE164(country.dial, national);
    if (value && value !== currentE164) {
      setCountry(parsed.country);
      setNational(parsed.national);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleCountry = (dialKey: string) => {
    const next = COUNTRIES.find((c) => `${c.name}|${c.dial}` === dialKey) ?? COUNTRIES[0];
    setCountry(next);
    onChange(toE164(next.dial, national));
  };

  const handleNational = (raw: string) => {
    // If the user pastes a full international number, auto-detect the country.
    if (raw.trim().startsWith("+") && raw.replace(/\D/g, "").length >= 8) {
      const detected = detectCountryFromNumber(raw);
      if (detected.dial) {
        const parsed = splitStoredPhone(raw);
        setCountry(parsed.country);
        setNational(parsed.national);
        onChange(toE164(parsed.country.dial, parsed.national));
        return;
      }
    }
    const cleaned = raw.replace(/[^\d\s-]/g, "");
    setNational(cleaned);
    onChange(toE164(country.dial, cleaned));
  };

  return (
    <div className="flex gap-2">
      <Select value={`${country.name}|${country.dial}`} onValueChange={handleCountry}>
        <SelectTrigger className="w-[118px] shrink-0" aria-label="Country code">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {COUNTRIES.map((c) => (
            <SelectItem key={`${c.name}|${c.dial}`} value={`${c.name}|${c.dial}`}>
              {c.flag} {c.dial || "Intl"}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={national}
        onChange={(e) => handleNational(e.target.value)}
        placeholder={placeholder ?? country.placeholder}
        className="flex-1"
      />
    </div>
  );
}
