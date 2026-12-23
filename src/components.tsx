import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function DemoTag({ children = 'Portfolio demo' }: { children?: ReactNode }) {
  return <span className="demo-tag"><span className="demo-dot" />{children}</span>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export function ButtonLink({ to, children, className = '' }: { to: string; children: ReactNode; className?: string }) {
  return <Link className={`button button-primary ${className}`} to={to}>{children}</Link>;
}

export function ResponsiveImage({
  src,
  alt,
  className = '',
  priority = false,
  sizes = '(max-width: 760px) 100vw, 60vw',
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  return <picture className={`responsive-image ${className}`}>
    <source type="image/webp" sizes={sizes} srcSet={`${src}-640.webp 640w, ${src}-1200.webp 1200w, ${src}-1600.webp 1600w`} />
    <img src={`${src}-1200.webp`} alt={alt} width="1600" height={src.includes('clinic-interior') ? 1186 : 1069} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" sizes={sizes} />
  </picture>;
}

export function PageHero({ eyebrow, title, body, description, image, imageAlt = '' }: { eyebrow: string; title: ReactNode; body?: string; description?: string; image?: string; imageAlt?: string }) {
  return <section className="page-hero shell"><div className="page-hero-copy"><Eyebrow>{eyebrow}</Eyebrow><h1>{title}</h1><p>{body ?? description}</p><DemoTag>Fictional U.S. studio</DemoTag></div>{image && <div className="page-hero-photo"><ResponsiveImage src={image} alt={imageAlt} /></div>}<span className="hero-index">L / D&nbsp; · &nbsp;STUDIO</span></section>;
}

export function SectionTitle({ eyebrow, title, body, description, align = 'left' }: { eyebrow: string; title: ReactNode; body?: string; description?: string; align?: 'left' | 'center' }) {
  return <div className={`section-title ${align === 'center' ? 'section-title-center' : ''}`}><Eyebrow>{eyebrow}</Eyebrow><h2>{title}</h2>{(body ?? description) && <p>{body ?? description}</p>}</div>;
}

export function InlineArrow() {
  return <ArrowRight aria-hidden="true" size={15} />;
}
