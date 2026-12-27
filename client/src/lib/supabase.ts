import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  console.warn("[Luxe Dental] Supabase env vars missing — check .env.local");
}

export const supabase = createClient(url ?? "https://mdxyvzkwfaljokgcppdl.supabase.co", anonKey ?? "", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: "patient" | "admin";
  created_at: string;
  updated_at: string;
};

export type Service = {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  short_description: string | null;
  description: string | null;
  price: number | null;
  currency: string;
  duration_minutes: number;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
};

export type Provider = {
  id: string;
  full_name: string;
  title: string | null;
  bio: string | null;
  avatar_url: string | null;
  is_active: boolean;
  sort_order: number;
};

export type AvailabilityRule = {
  id: string;
  provider_id: string | null;
  day_of_week: number;
  start_time: string | null;
  end_time: string | null;
  break_start: string | null;
  break_end: string | null;
  is_closed: boolean;
};

export type BlockedTime = {
  id: string;
  provider_id: string | null;
  blocked_date: string;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
};

export type Appointment = {
  id: string;
  patient_id: string;
  service_id: string;
  provider_id: string | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: "pending" | "confirmed" | "rejected" | "cancelled" | "completed";
  price_snapshot: number | null;
  currency: string;
  notes: string | null;
  cancellation_reason: string | null;
  created_at: string;
  services?: Pick<Service, "name" | "duration_minutes"> | null;
  profiles?: Pick<Profile, "full_name" | "email" | "phone"> | null;
  providers?: Pick<Provider, "full_name"> | null;
};

export type ClinicSettings = {
  id: string;
  clinic_name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  timezone: string;
  appointment_duration_minutes: number;
  advance_booking_days: number;
  min_notice_hours: number;
  currency: string;
};

export type Testimonial = {
  id: string;
  patient_name: string;
  rating: number;
  content: string;
  service_name: string | null;
  is_published: boolean;
  is_sample: boolean;
};
