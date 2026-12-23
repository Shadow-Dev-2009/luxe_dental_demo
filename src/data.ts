export type Service = {
  id: string;
  name: string;
  category: string;
  description: string;
  detail: string;
  price: number;
  duration: string;
};

export const clinic = {
  name: 'Luxe Dental Studio',
  city: 'Brooklyn, New York',
  address: '1 Sample Lane, Brooklyn, NY 11201 · fictional demo address',
  phone: '(212) 555-0147',
  email: 'hello@luxedental.example',
  hours: 'Mon–Fri, 8:00 am–5:00 pm',
};

export const services: Service[] = [
  {
    id: 'cosmetic', name: 'Cosmetic Dentistry', category: 'A little more you',
    description: 'Subtle, considered options for the smile you already love.',
    detail: 'A sample category for whitening, bonding, and other aesthetic conversations. This is fictional portfolio content, not a recommendation or treatment offer.',
    price: 395, duration: '45–90 min',
  },
  {
    id: 'general', name: 'General Dentistry', category: 'The everyday essentials',
    description: 'Thoughtful preventive visits and routine care, made comfortable.',
    detail: 'A fictional overview of routine dental care. Actual care, availability, and costs depend on a licensed local practice.',
    price: 149, duration: '30–60 min',
  },
  {
    id: 'restorative', name: 'Restorative Dentistry', category: 'Restore with intention',
    description: 'Illustrative restorative services, explained in plain language.',
    detail: 'This sample category represents restorative options such as crowns and fillings. It is not a clinical assessment or quote.',
    price: 690, duration: '60–90 min',
  },
  {
    id: 'aligners', name: 'Clear Aligners', category: 'A clearer path',
    description: 'A sample aligner journey designed around your daily routine.',
    detail: 'The page demonstrates how an aligner service might be presented. Suitability, outcomes, and fees vary and require a real dental professional.',
    price: 2950, duration: 'Consultation · 45 min',
  },
  {
    id: 'whitening', name: 'Teeth Whitening', category: 'A brighter feeling',
    description: 'A demo service card for a brighter, confidence-first experience.',
    detail: 'This illustrative whitening service is fictional. No procedure, advice, or result is being offered.',
    price: 425, duration: '60 min',
  },
  {
    id: 'implants', name: 'Dental Implants', category: 'Rebuild with care',
    description: 'A simple introduction to one of dentistry’s restorative options.',
    detail: 'This sample listing shows how a complex service could be explained. It is not a treatment plan, diagnosis, or quote.',
    price: 3950, duration: 'Consultation · 60 min',
  },
];

export const testimonials = [
  { name: 'Nora L.', label: 'Sample story', quote: 'The whole experience felt calm and considered. I knew what to expect at every step.', initials: 'NL' },
  { name: 'Marcus R.', label: 'Fictional demo content', quote: 'I appreciated how clearly everything was explained. The space felt welcoming from the start.', initials: 'MR' },
  { name: 'Avery C.', label: 'Sample story', quote: 'A thoughtful design, a friendly team, and a visit that never felt rushed.', initials: 'AC' },
];

export const formatUSD = (amount: number) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
}).format(amount);
