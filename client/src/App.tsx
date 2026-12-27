import { lazy, Suspense, useState } from "react";
import { Route, Switch, useLocation } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider, useAuth } from "@/lib/auth";
import { CustomerNavbar, CustomerFooter } from "@/components/shared";
import { MyAccountModal } from "@/components/account-modals";
import AdminLayout from "@/components/AdminLayout";
import NotFound from "@/pages/NotFound";
import { Skeleton } from "@/components/ui/skeleton";

const HomePage = lazy(() => import("./pages/HomePage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const BookingPage = lazy(() => import("./pages/BookingPage"));
const SignInPage = lazy(() => import("./pages/SignInPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const AdminLoginPage = lazy(() => import("./pages/AdminLoginPage"));
const AdminDashboardPage = lazy(() => import("./pages/AdminDashboardPage"));
const AdminBookingsPage = lazy(() => import("./pages/AdminBookingsPage"));
const AdminServicesPage = lazy(() => import("./pages/AdminServicesPage"));
const AdminSettingsPage = lazy(() => import("./pages/AdminSettingsPage"));

function PageFallback() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14" aria-busy="true">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="mt-4 h-5 w-96 max-w-full" />
      <Skeleton className="mt-8 h-64 w-full rounded-3xl" />
    </div>
  );
}

function Shell() {
  const [location, navigate] = useLocation();
  const { user } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);
  const [preselectServiceId, setPreselectServiceId] = useState<string | undefined>(undefined);

  const goBook = (serviceId?: string) => {
    if (serviceId) setPreselectServiceId(serviceId);
    navigate(serviceId ? `/booking?service=${serviceId}` : "/booking");
    window.scrollTo({ top: 0 });
  };

  const signedIn = () => {
    // After auth, return to booking if the user came from there.
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) navigate(next);
  };

  if (location.startsWith("/admin")) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Switch>
          <Route path="/admin/login" component={AdminLoginPage} />
          <Route path="/admin">
            <AdminLayout><AdminDashboardPage /></AdminLayout>
          </Route>
          <Route path="/admin/bookings">
            <AdminLayout><AdminBookingsPage /></AdminLayout>
          </Route>
          <Route path="/admin/services">
            <AdminLayout><AdminServicesPage /></AdminLayout>
          </Route>
          <Route path="/admin/settings">
            <AdminLayout><AdminSettingsPage /></AdminLayout>
          </Route>
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fdfcfa]">
      <CustomerNavbar onAccount={() => setAccountOpen(true)} onLoginRequired={() => navigate("/sign-in")} />
      <div className="flex-1">
        <Suspense fallback={<PageFallback />}>
          <Switch>
            <Route path="/">{<HomePage onBook={goBook} />}</Route>
            <Route path="/services">{<ServicesPage onBook={goBook} />}</Route>
            <Route path="/booking">
              <BookingPage preselectServiceId={preselectServiceId} onPreselectUsed={() => setPreselectServiceId(undefined)} openAccount={() => setAccountOpen(true)} />
            </Route>
            <Route path="/sign-in">{<SignInPage onSignedIn={signedIn} />}</Route>
            <Route path="/register">{<RegisterPage onSignedIn={signedIn} />}</Route>
            <Route path="/404" component={NotFound} />
            <Route component={NotFound} />
          </Switch>
        </Suspense>
      </div>
      <CustomerFooter />
      {user && <MyAccountModal open={accountOpen} onClose={() => setAccountOpen(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <AuthProvider>
            <Shell />
            <Toaster richColors position="top-center" />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
