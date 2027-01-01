import { supabase, type AvailableSlotRow } from "./supabase";
import { formatTime } from "./utils";

export function normalizeSlotRows(rows: AvailableSlotRow[], anyProvider = false) {
  const mapped = rows.map((row) => ({
    start: row.start_time,
    end: row.end_time,
    label: formatTime(row.start_time),
    providerId: row.provider_id,
    providerName: row.provider_name,
    startAt: row.start_at,
    endAt: row.end_at,
    durationMinutes: row.duration_minutes,
  }));
  if (!anyProvider) return mapped;
  const unique = new Map<string, (typeof mapped)[number]>();
  for (const slot of mapped) if (!unique.has(slot.start)) unique.set(slot.start, slot);
  return [...unique.values()];
}

export function bookingErrorMessage(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "";
  const text = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  if (/23p01|exclusion|overlap|slot.*(unavailable|taken)|already reserved|hold.*(expired|invalid)/.test(text))
    return "This appointment time has just been reserved or your hold has expired. Please refresh availability and select another time.";
  return error.message || "Unable to complete this scheduling request. Please try again.";
}

export async function getAvailableSlots(serviceId: string, date: string, providerId: string | null) {
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_service_id: serviceId, p_appointment_date: date, p_provider_id: providerId,
  });
  if (error) throw error;
  return (data ?? []) as AvailableSlotRow[];
}

export async function releaseHold(appointmentId: string | null) {
  if (!appointmentId) return;
  await supabase.rpc("release_appointment_hold", { p_appointment_id: appointmentId });
}
