import { useState, type FormEvent } from 'react';
import { services, testimonials, formatUSD } from '../data';
import { DemoTag, Eyebrow, ButtonLink, ResponsiveImage, PageHero, SectionTitle } from '../components';
import { useApp } from '../context';
import { saveContactMessage } from '../lib/demoStore';

type ContactValues = {
  name: string;
  email: string;
  phone: string;
  message: string;
};

const emptyContact: ContactValues = { name: '', email: '', phone: '', message: '' };

export function HomePage() {
  const featuredServices = services.slice(0, 3);
  const featuredTestimonials = testimonials.slice(0, 2);

  return (
    <div>
      <section className="home-hero shell" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <Eyebrow>Brooklyn, New York · Fictional studio</Eyebrow>
          <h1 id="home-title">A more thoughtful kind of dental visit.</h1>
          <p>
            Luxe Dental Studio is a fictional portfolio concept shaped around calm details,
            considered design, and a little more room to feel at ease.
          </p>
          <div className="hero-actions">
            <ButtonLink to="/services">Explore sample services</ButtonLink>
            <ButtonLink to="/about" className="button-ghost">Meet the concept</ButtonLink>
          </div>
          <DemoTag>Fictional portfolio demo</DemoTag>
        </div>
        <div className="home-hero-visual">
          <ResponsiveImage
            src="/images/clinic-hero"
            alt="Editorial view of a bright, contemporary dental studio interior"
            className="hero-photo"
            priority
            sizes="(max-width: 760px) 100vw, 55vw"
          />
          <p className="hero-photo-note">A visual direction for a fictional Brooklyn studio.</p>
        </div>
      </section>

      <section className="value-strip shell" aria-label="Studio values">
        <p>Designed for a gentler rhythm</p>
        <p>Warm materials, considered spaces</p>
        <p>Always a fictional demo</p>
      </section>

      <section className="home-about shell">
        <div>
          <Eyebrow>Our point of view</Eyebrow>
          <h2>Care should feel considered from the moment you arrive.</h2>
        </div>
        <div>
          <p>
            This independent concept pairs a neighborhood sensibility with a quiet, modern
            aesthetic. Every studio detail and service description on this site is illustrative
            only—not a real clinic or a source of clinical guidance.
          </p>
          <ButtonLink to="/about" className="button-ghost">Read our story</ButtonLink>
        </div>
      </section>

      <section className="shell section-block" aria-labelledby="home-services-title">
        <SectionTitle eyebrow="The menu · sample only" title="A few considered offerings" description="Illustrative services and prices for this fictional portfolio—not available for purchase or booking." />
        <div className="service-grid">
          {featuredServices.map((service) => (
            <article className="service-card" key={service.id}>
              <Eyebrow>{service.category}</Eyebrow>
              <h3>{service.name}</h3>
              <p>{service.description}</p>
              <p className="service-price">Sample price <strong>{formatUSD(service.price)}</strong></p>
              <ButtonLink to={`/services#${service.id}`} className="button-ghost">View sample details</ButtonLink>
            </article>
          ))}
        </div>
        <div className="section-link"><ButtonLink to="/services">See all sample services</ButtonLink></div>
      </section>

      <section className="review-band shell" aria-labelledby="home-reviews-title">
        <div className="review-band-intro">
          <Eyebrow>Words from a concept</Eyebrow>
          <h2 id="home-reviews-title">A fictional impression, thoughtfully told.</h2>
          <p>These sample testimonials are invented for the demo and do not describe real patients.</p>
          <ButtonLink to="/testimonials" className="button-ghost">More demo testimonials</ButtonLink>
        </div>
        {featuredTestimonials.map((testimonial) => (
          <blockquote className="testimonial-card" key={`${testimonial.name}-${testimonial.initials}`}>
            <p>“{testimonial.quote}”</p>
            <footer><strong>{testimonial.name}</strong><span>{testimonial.label}</span></footer>
          </blockquote>
        ))}
      </section>

      <section className="cta-band shell">
        <div>
          <Eyebrow>A portfolio concept</Eyebrow>
          <h2>Curious about the studio idea?</h2>
          <p>Explore the fictional brand, its sample menu, and the design story.</p>
        </div>
        <ButtonLink to="/contact">Visit the demo contact page</ButtonLink>
      </section>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="shell">
      <PageHero
        eyebrow="About the concept"
        title="A neighborhood studio, imagined with intention."
        description="Luxe Dental Studio is a fictional Brooklyn, New York portfolio demo exploring a warm, editorial approach to a dental-studio brand."
        image="/images/clinic-interior"
        imageAlt="Warm, light-filled interior used as visual inspiration for a fictional studio"
      />
      <section className="about-grid section-block" aria-labelledby="about-story-title">
        <div>
          <Eyebrow>The idea</Eyebrow>
          <h2 id="about-story-title">Make the experience feel human, not hurried.</h2>
        </div>
        <div>
          <p>
            This concept starts with a simple design question: what if a dental-studio identity
            felt as welcoming as a favorite neighborhood space? The answer here is a restrained
            palette, tactile materials, and clear, unhurried communication.
          </p>
          <p>
            Luxe Dental Studio is not an operating practice. All names, offerings, prices,
            imagery, and details on this site are fictional and provided for portfolio demonstration.
          </p>
        </div>
      </section>

      <section className="section-block" aria-labelledby="values-title">
        <SectionTitle eyebrow="Guiding principles" title="The details behind the feeling" description="A brand exercise in clarity, warmth, and considered design." />
        <div className="values-grid">
          <article><span>01</span><h3>Calm by design</h3><p>Thoughtful visual choices that make a space feel grounded and welcoming.</p></article>
          <article><span>02</span><h3>Clear by default</h3><p>Plain-language information, with no confusing promises or fine-print surprises.</p></article>
          <article><span>03</span><h3>Rooted in place</h3><p>A fictional Brooklyn point of view shaped by neighborhood character and city texture.</p></article>
        </div>
      </section>

      <section className="team-grid section-block" aria-labelledby="team-title">
        <SectionTitle eyebrow="The people · fictional" title="A team imagined for the story" description="The following sample names and roles are fictional. They do not represent real providers or staff." />
        <article className="team-card">
          <span className="team-initials" aria-hidden="true">LS</span>
          <div><h3>Luxe Studio Collective</h3><p>Fictional creative team · Brooklyn, NY setting</p></div>
          <DemoTag>Demo content</DemoTag>
        </article>
      </section>

      <section className="numbers-row" aria-label="Fictional studio concept details">
        <div><strong>01</strong><span>imagined studio</span></div>
        <div><strong>Brooklyn</strong><span>fictional setting</span></div>
        <div><strong>100%</strong><span>portfolio concept</span></div>
      </section>
    </div>
  );
}

export function ServicesPage() {
  return (
    <div className="shell">
      <PageHero
        eyebrow="Sample menu · fictional"
        title="A considered menu, for a concept studio."
        description="Explore illustrative service descriptions and sample prices in U.S. dollars. This fictional demo does not offer real dental services or clinical advice."
        image="/images/clinic-interior"
        imageAlt="Bright contemporary dental studio interior used as a local demo image"
      />
      <section className="section-block" aria-label="Fictional sample services">
        <div className="service-grid">
          {services.map((service) => (
            <article className="service-card" id={service.id} key={service.id}>
              <Eyebrow>{service.category}</Eyebrow>
              <h2>{service.name}</h2>
              <p>{service.description}</p>
              <p className="service-price">Sample price <strong>{formatUSD(service.price)}</strong></p>
              <p className="service-duration">Illustrative duration: {service.duration}</p>
              <details>
                <summary>Read the sample description</summary>
                <p>{service.detail}</p>
                <p className="demo-disclaimer">Fictional description for portfolio demonstration only; not clinical guidance.</p>
              </details>
              <ButtonLink to={`/book?service=${encodeURIComponent(service.id)}`} className="button-ghost">View demo booking path</ButtonLink>
            </article>
          ))}
        </div>
        <p className="demo-note"><DemoTag>Fictional demo</DemoTag> Prices are illustrative USD amounts, not quotes or offers. The booking path is a non-transactional portfolio link.</p>
      </section>
    </div>
  );
}

export function TestimonialsPage() {
  return (
    <div className="shell">
      <PageHero
        eyebrow="Stories · fictional"
        title="A feeling, told through imagined voices."
        description="These sample testimonials are fabricated as part of the Luxe Dental Studio portfolio concept. No testimonial on this page comes from a real patient."
        image="/images/clinic-interior"
        imageAlt="Sunlit, neutral clinic interior in the fictional portfolio demo"
      />
      <section className="testimonial-disclosure" aria-label="Fictional content disclosure">
        <DemoTag>Fictional testimonials</DemoTag>
        <p>All names, labels, and quotes below are invented demo content. They are not endorsements, patient reviews, or claims about a real practice.</p>
      </section>
      <section className="testimonial-grid section-block" aria-label="Sample fictional testimonials">
        {testimonials.map((testimonial) => (
          <blockquote className="testimonial-card" key={`${testimonial.name}-${testimonial.initials}`}>
            <span className="testimonial-initials" aria-hidden="true">{testimonial.initials}</span>
            <p>“{testimonial.quote}”</p>
            <footer><strong>{testimonial.name}</strong><span>{testimonial.label}</span></footer>
          </blockquote>
        ))}
      </section>
    </div>
  );
}

export function ContactPage() {
  const { notify } = useApp();
  const [values, setValues] = useState<ContactValues>(emptyContact);
  const [sent, setSent] = useState(false);
  const [saveError, setSaveError] = useState('');

  function updateField(field: keyof ContactValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (saveError) setSaveError('');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError('');
    try {
      saveContactMessage(values);
      setSent(true);
      notify('Demo message saved locally. Nothing was sent to a real clinic.', 'success');
    } catch {
      setSaveError('We could not save this demo message locally. Your entries are still here; please try again.');
      notify('The demo message could not be saved locally.', 'error');
    }
  }

  return (
    <div className="shell">
      <PageHero
        eyebrow="Contact · demo only"
        title="A note to the fictional studio."
        description="This form is a local portfolio interaction only. There is no real clinic, inbox, appointment service, or external connection behind it."
        image="/images/clinic-interior"
        imageAlt="Calm, modern dental studio interior used for the fictional contact page"
      />
      <div className="contact-layout section-block">
        <aside className="contact-info" aria-labelledby="contact-info-title">
          <Eyebrow>Fictional Brooklyn setting</Eyebrow>
          <h2 id="contact-info-title">A neighborhood, not an address.</h2>
          <p>Luxe Dental Studio is imagined in Brooklyn, New York. No real location or contact details are associated with this demo.</p>
          <div className="map-illustration" role="img" aria-label="Decorative illustration of a fictional Brooklyn neighborhood; not a real map">
            <span className="map-block map-block-one" aria-hidden="true"></span>
            <span className="map-block map-block-two" aria-hidden="true"></span>
            <span className="map-block map-block-three" aria-hidden="true"></span>
            <span className="map-block map-block-four" aria-hidden="true"></span>
            <span className="map-street map-street-one" aria-hidden="true"></span>
            <span className="map-street map-street-two" aria-hidden="true"></span>
            <span className="map-marker" aria-hidden="true">✦</span>
            <p>Fictional Brooklyn area · illustration only</p>
          </div>
        </aside>

        <section className="contact-form-wrap" aria-labelledby="contact-form-title">
          <Eyebrow>Local demo form</Eyebrow>
          <h2 id="contact-form-title">Send a sample note</h2>
          {sent ? (
            <div className="form-success" role="status" aria-live="polite">
              <h3>Your demo note was saved locally.</h3>
              <p>Nothing was sent to a real clinic, provider, or inbox. Thank you for exploring this fictional portfolio concept.</p>
              <button type="button" className="button button-ghost" onClick={() => setSent(false)}>Write another demo note</button>
            </div>
          ) : (
            <form className="contact-form" onSubmit={handleSubmit}>
              <p>Every field is required. Entries stay in this local demo store only.</p>
              <div className="form-field">
                <label htmlFor="contact-name">Name</label>
                <input id="contact-name" name="name" autoComplete="name" required value={values.name} onChange={(event) => updateField('name', event.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="contact-email">Email</label>
                <input id="contact-email" name="email" type="email" autoComplete="email" required value={values.email} onChange={(event) => updateField('email', event.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="contact-phone">Phone</label>
                <input id="contact-phone" name="phone" type="tel" autoComplete="tel" required value={values.phone} onChange={(event) => updateField('phone', event.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="contact-message">Message</label>
                <textarea id="contact-message" name="message" rows={5} required value={values.message} onChange={(event) => updateField('message', event.target.value)} />
              </div>
              {saveError && <p className="form-error" role="alert">{saveError}</p>}
              <button className="button button-primary" type="submit">Save demo message locally</button>
              <p className="form-privacy-note">No appointment will be made. No real clinic will receive this message.</p>
            </form>
          )}
        </section>
      </div>

      <section className="section-block" aria-labelledby="faq-title">
        <SectionTitle eyebrow="A few clarifications" title="Good to know" description="The essentials about this fictional portfolio experience." />
        <div className="faq-grid">
          <details className="faq-row"><summary>Is Luxe Dental Studio a real clinic?</summary><p>No. It is a fictional design and portfolio demo set in Brooklyn, New York.</p></details>
          <details className="faq-row"><summary>Are the prices or testimonials real?</summary><p>No. All prices, services, names, quotes, and descriptions are illustrative sample content only.</p></details>
          <details className="faq-row"><summary>Does the form contact anyone?</summary><p>No. Submissions are stored only in the local demo store; nothing is sent to a real clinic or external service.</p></details>
        </div>
      </section>
    </div>
  );
}
