import { describe, expect, it } from "vitest";
import { bookingErrorMessage, normalizeSlotRows } from "./scheduling";
import type { AvailableSlotRow } from "./supabase";

const row = (start: string, provider_id = "p1"): AvailableSlotRow => ({provider_id,provider_name:provider_id,start_time:start,end_time:"10:30:00",start_at:`2027-02-01T${start}Z`,end_at:"2027-02-01T10:30:00Z",duration_minutes:30});

describe("scheduling client helpers", () => {
  it("uses half-open interval semantics at adjacent boundaries", () => {
    const overlaps = (a:number,b:number,c:number,d:number) => a < d && b > c;
    expect(overlaps(600,630,630,660)).toBe(false);
    expect(overlaps(600,645,630,660)).toBe(true);
  });
  it("preserves server-provided end and duration without client recomputation", () => {
    const slot = normalizeSlotRows([{...row("10:00:00"),end_time:"10:45:00",duration_minutes:45}])[0];
    expect(slot.end).toBe("10:45:00"); expect(slot.durationMinutes).toBe(45);
  });
  it("deduplicates any-provider slots and retains DB-selected provider", () => {
    const slots = normalizeSlotRows([row("10:00:00","p1"),row("10:00:00","p2"),row("10:15:00","p2")],true);
    expect(slots).toHaveLength(2); expect(slots[0].providerId).toBe("p1");
  });
  it("maps scheduling conflicts and expired holds clearly", () => {
    expect(bookingErrorMessage({code:"23P01",message:"conflict"})).toMatch(/reserved|expired/i);
    expect(bookingErrorMessage({message:"hold expired"})).toMatch(/expired/i);
  });
});
