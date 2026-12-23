import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X, Sparkles } from 'lucide-react';
import { AppProvider, useApp } from './context';
import { clinic } from './data';
import { getCurrentProfile, signOut } from './lib/demoStore';

const HomePage = lazy(() => import('./pages/marketing').then((module) => ({ default: module.HomePage })));
const AboutPage = lazy(() => import('./pages/marketing').then((module) => ({ default: module.AboutPage })));
const ServicesPage = lazy(() => import('./pages/marketing').then((module) => ({ default: module.ServicesPage })));
const TestimonialsPage = lazy(() => import('./pages/marketing').then((module) => ({ default: module.TestimonialsPage })));
const ContactPage = lazy(() => import('./pages/marketing').then((module) => ({ default: module.ContactPage })));
const SignInPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.SignInPage })));
const RegisterPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.RegisterPage })));
const VerifyPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.VerifyPage })));
const BookingPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.BookingPage })));
const AccountPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.AccountPage })));
const PaymentPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.PaymentPage })));
const PaymentResultPage = lazy(() => import('./pages/flows').then((module) => ({ default: module.PaymentResultPage })));

export default function App() {
  return <BrowserRouter><AppProvider initialProfile={getCurrentProfile()}><SiteShell /></AppProvider></BrowserRouter>;
}

function SiteShell() {
  const location = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [location.pathname]);
  return <div className="app-shell"><a className="skip-link" href="#main-content">Skip to content</a><Header /><main id="main-content"><Suspense fallback={<RouteSkeleton />}><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/about" element={<AboutPage />} />
    <Route path="/services" element={<ServicesPage />} />
    <Route path="/testimonials" element={<TestimonialsPage />} />
    <Route path="/contact" element={<ContactPage />} />
    <Route path="/sign-in" element={<SignInPage />} />
    <Route path="/create-account" element={<RegisterPage />} />
    <Route path="/verify" element={<VerifyPage />} />
    <Route path="/book" element={<Protected><BookingPage /></Protected>} />
    <Route path="/account" element={<Protected><AccountPage /></Protected>} />
    <Route path="/payment" element={<Protected><PaymentPage /></Protected>} />
    <Route path="/payment-result" element={<Protected><PaymentResultPage /></Protected>} />
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense></main><Footer /></div>;
}

function Protected({ children }: { children: ReactNode }) {
  const { profile } = useApp();
  const location = useLocation();
  return profile ? <>{children}</> : <Navigate to="/sign-in" replace state={{ returnTo: `${location.pathname}${location.search}` }} />;
}

function Header() {
  const { profile, setProfile, notify } = useApp();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const logout = () => { signOut(); setProfile(null); notify('You are signed out of this local demo.'); };
  return <>
    <div className="announcement"><span>Thoughtful care, made a little more human.</span><span className="demo-pill"><Sparkles size={12} /> FICTIONAL U.S. DEMO</span></div>
    <header className="site-header"><div className="header-inner">
      <Link className="brand" to="/" aria-label="Luxe Dental Studio home"><span className="brand-mark">L<span>·</span></span><span className="brand-text"><strong>LUXE</strong><small>DENTAL STUDIO</small></span></Link>
      <nav className={`main-nav ${open ? 'is-open' : ''}`} aria-label="Main navigation"><Link to="/about">Our studio</Link><Link to="/services">Care & services</Link><Link to="/testimonials">Stories</Link><Link to="/contact">Contact</Link>
        <div className="mobile-nav-actions"><Link to={profile ? '/account' : '/sign-in'}>{profile ? 'My account' : 'Sign in'}</Link><Link className="button button-primary" to="/book">Book a demo visit <ArrowRight size={15} /></Link></div>
      </nav>
      <div className="header-actions">{profile ? <button className="text-link" type="button" onClick={logout}>Sign out</button> : <Link className="text-link" to="/sign-in">Sign in</Link>}<Link className="button button-primary header-cta" to="/book">Book a demo visit <ArrowRight size={15} /></Link></div>
      <button className="menu-toggle" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div></header>
  </>;
}

function Footer() {
  const { notify } = useApp();
  return <footer className="site-footer"><div className="footer-main shell"><div className="footer-brand"><Link className="brand" to="/"><span className="brand-mark">L<span>·</span></span><span className="brand-text"><strong>LUXE</strong><small>DENTAL STUDIO</small></span></Link><p>A softer approach to the everyday.<br /><span>Made for this portfolio demo.</span></p></div>
    <div className="footer-col"><strong>Explore</strong><Link to="/about">Our studio</Link><Link to="/services">Services</Link><Link to="/testimonials">Sample stories</Link><Link to="/contact">Contact</Link></div>
    <div className="footer-col"><strong>Next steps</strong><Link to="/book">Book a demo visit</Link><Link to="/account">My demo account</Link><button type="button" onClick={() => notify('This is a fictional WhatsApp demo. No message was sent.')}>WhatsApp demo</button></div>
    <div className="footer-col footer-contact"><strong>Say hello</strong><span>{clinic.phone} · demo number</span><span>{clinic.email}</span><span>{clinic.city}</span></div>
  </div><div className="footer-bottom shell"><span>© {new Date().getFullYear()} Luxe Dental Studio · Portfolio demo</span><p>Luxe Dental Studio is fictional. No real care, appointments, advice, or payments are provided.</p></div></footer>;
}

function RouteSkeleton() {
  return <section className="route-skeleton shell" role="status" aria-label="Loading page"><div className="skeleton-copy"><span className="skeleton-line short" /><span className="skeleton-line title" /><span className="skeleton-line title mid" /><span className="skeleton-line body" /><span className="skeleton-line body short" /></div><div className="skeleton-image" /><span className="sr-only">Loading page…</span></section>;
}

function NotFound() {
  return <section className="not-found shell"><p className="eyebrow">404 · Not found</p><h1>We couldn’t find that page.</h1><p>Try exploring the studio from the beginning.</p><Link className="button button-primary" to="/">Back to the homepage <ArrowRight size={15} /></Link></section>;
}
