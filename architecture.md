# Luxe Dental Studio — Architecture

Demo portfolio project (not a real clinic). Backend: Supabase Postgres (project luxe-dental-studio, ap-south-1) with RLS on all 9 tables + SECURITY DEFINER booking RPCs. Frontend: React/Vite/Tailwind/shadcn, wouter routing, TanStack Query. No service-role key in the browser — only the publishable key; all authorization enforced by RLS + RPCs.

Pages (exactly 10): / Home, /services, /booking, /sign-in, /register; /admin/login, /admin Dashboard, /admin/bookings, /admin/services, /admin/settings. Modals: My Account, Edit Profile, Forgot Password, My Bookings, Booking Details, Cancel, Reschedule, Confirmation, Login Required, admin confirmations.

Booking integrity: create_appointment RPC takes advisory lock per date, revalidates service active/price snapshot, working hours, breaks, blocked times, advance window, min notice, overlap; idempotency_key prevents duplicate submits. Reschedule RPC revalidates the same way.

Design: calm clinical luxury — deep teal primary, warm ivory background, serif display (Fraunces) + Inter body, restrained radius/shadows, status badges. Admin: dense, table-first, sidebar layout.
