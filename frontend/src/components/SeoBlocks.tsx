import Link from "next/link";
import { canonicalUrl } from "@/lib/seo";
export interface BreadcrumbItem {
  label: string;
  href?: string;
}
export interface FaqItem {
  question: string;
  answer: string;
}
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.label,
      ...(item.href ? { item: canonicalUrl(item.href) } : {}),
    })),
  };
  return (
    <>
      <JsonLd data={schema} />
      <nav aria-label="Breadcrumb" className="text-xs text-ink-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          {items.map((item, idx) => {
            const isLast = idx === items.length - 1;
            return (
              <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && <span aria-hidden="true">/</span>}
                {item.href && !isLast ? (
                  <Link href={item.href} prefetch className="transition-colors hover:text-accent">
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current={isLast ? "page" : undefined} className="font-medium text-ink-secondary">
                    {item.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
export function FaqSection({
  heading = "Frequently asked questions",
  subheading = "Everything you need to know about domi interviews, verification, and local privacy.",
  items,
}: {
  heading?: string;
  subheading?: string;
  items: FaqItem[];
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
  return (
    <section aria-labelledby="faq-heading" className="space-y-6">
      <JsonLd data={schema} />
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">FAQ</p>
        <h2 id="faq-heading" className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
          {heading}
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">{subheading}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((faq) => (
          <article key={faq.question} className="fy-card p-5 sm:p-6">
            <h3 className="text-base font-semibold text-ink-primary">{faq.question}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{faq.answer}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
