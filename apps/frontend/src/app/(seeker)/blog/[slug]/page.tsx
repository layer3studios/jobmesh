// FILE: src/app/(seeker)/blog/[slug]/page.tsx
// One blog post. Markdown from the blog_posts collection (written in the admin
// panel at /admin/blog, served by /api/public/blog), rendered on the server
// (no raw HTML — react-markdown without rehype-raw, as in shared/Markdown.tsx),
// with Article + BreadcrumbList + FAQPage JSON-LD.
//
// The reading layout is deliberate, not decorative. Average scroll depth is
// about 50% on desktop and 45% on mobile, so this page is built for a reader
// who will probably not reach the end: the standfirst states the finding, the
// contents rail shows the shape of the argument, and the progress rail shows
// how much is left. Styles live in styles/blog.css.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { JsonLd } from '../../../../components/schema/JsonLd';
import BlogReader from '../../../../components/seeker/blog/BlogReader';
import { getPublishedBlogPostServer, getPublishedBlogPostsServer } from '../../../../lib/server-api/blog';
import { buildArticleSchema, buildBreadcrumbListSchema, buildFaqPageSchema } from '../../../../lib/schema';
import { buildOutline, readingMinutes, slugifyHeading } from '../../../../lib/blog-outline';
import { absoluteUrl } from '../../../../lib/site-url';

// New posts appear without a deploy: pages render on first request, then cache.
export const revalidate = 60;

// There is deliberately NO generateStaticParams here.
//
// It used to be present, and it made every published post return 500 with
// digest DYNAMIC_SERVER_USAGE. The (seeker) layout calls getSeekerMeServer(),
// which reads the seeker cookie, so every page in this group is inherently
// dynamic. Declaring generateStaticParams asks Next to render this page
// statically inside a layout that cannot be static, and the render throws.
//
// The sibling listing page never hit this because it declares no params and is
// simply rendered per request. Nothing is lost by matching it: freshness still
// comes from the 60-second data cache in publicServerFetch, so repeat renders
// do not re-hit Express.

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPostServer(slug).catch(() => null);
  if (!post) return { title: 'Post not found', robots: { index: false } };
  const url = absoluteUrl(`/blog/${post.slug}`);
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article', title: post.title, description: post.description, url, locale: 'en_IN',
      publishedTime: post.publishedAt ?? undefined, modifiedTime: post.updatedAt ?? post.publishedAt ?? undefined, tags: post.tags,
    },
    twitter: { card: 'summary', title: post.title, description: post.description },
  };
}

/** The visible text of a heading, so its id matches the contents entry. */
function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (typeof node === 'object' && 'props' in node) {
    return nodeText((node as { props?: { children?: ReactNode } }).props?.children);
  }
  return '';
}

/**
 * Markdown element renderers.
 *
 * remark-gfm parses tables and headings; without a renderer here they fall
 * back to browser defaults, which on a dark page means black-on-white tables.
 * Each one carries a class from styles/blog.css instead.
 */
function buildComponents(): Components {
  // Headings repeat across a post, so ids are deduplicated the same way the
  // outline does it — otherwise two "Frequently asked questions" sections
  // would share an anchor.
  const used = new Map<string, number>();

  return {
    a: ({ href, children }) => (href?.startsWith('/')
      ? <Link href={href}>{children}</Link>
      : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>),

    h2: ({ children }) => {
      const text = nodeText(children);
      const base = slugifyHeading(text);
      const seen = used.get(base) ?? 0;
      used.set(base, seen + 1);
      const id = seen === 0 ? base : `${base}-${seen + 1}`;
      return (
        <h2 id={id}>
          <a className="bl-anchor" href={`#${id}`} aria-label={`Link to ${text}`}>#</a>
          {children}
        </h2>
      );
    },

    h3: ({ children }) => <h3 id={slugifyHeading(nodeText(children))}>{children}</h3>,

    // Two wrappers on purpose: the outer one draws the card and clips the
    // rounded corners, the inner one scrolls. Scrolling the element that has
    // the border would slide the border away with the content.
    table: ({ children }) => (
      <div className="bl-tablewrap">
        <div className="bl-tablescroll">
          <table>{children}</table>
        </div>
      </div>
    ),
  };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedBlogPostServer(slug);
  if (!post) notFound();

  const others = (await getPublishedBlogPostsServer().catch(() => []))
    .filter(other => other.slug !== post.slug)
    .slice(0, 3);

  const publishedAt = post.publishedAt ?? post.updatedAt ?? new Date().toISOString();
  const faqSchema = buildFaqPageSchema(post.body);
  const outline = buildOutline(post.body);
  const minutes = readingMinutes(post.body);

  return (
    <main className="bl-page">
      <JsonLd schema={buildArticleSchema({
        title: post.title, description: post.description, path: `/blog/${post.slug}`,
        publishedAt, updatedAt: post.updatedAt ?? undefined, author: post.author,
      })} />
      <JsonLd schema={buildBreadcrumbListSchema([
        { name: 'Blog', path: '/blog' },
        { name: post.title, path: `/blog/${post.slug}` },
      ])} />
      {/* Emitted only when the post actually has an FAQ section, so the markup
          always matches what the reader can see. */}
      {faqSchema && <JsonLd schema={faqSchema} />}

      <BlogReader headingIds={outline.map(entry => entry.id)} />

      <div className="bl-shell">
        {/* Contents rail. Hidden below 1180px by CSS rather than unmounted, so
            the markup stays in the document for assistive technology. */}
        <nav className="bl-toc" aria-label="On this page">
          {outline.length > 1 && (
            <>
              <p className="bl-toc__label">On this page</p>
              <ul className="bl-toc__list">
                {outline.map(entry => (
                  <li key={entry.id}>
                    <a className="bl-toc__link" href={`#${entry.id}`} data-toc-for={entry.id}>
                      {entry.text}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>

        <div>
          <Link href="/blog" className="bl-back">
            <span className="bl-back__arrow" aria-hidden="true">←</span> All guides
          </Link>

          <article>
            <header className="bl-head">
              <p className="bl-head__eyebrow">Guide</p>
              <h1 className="font-display bl-title">{post.title}</h1>
              {post.description && <p className="bl-standfirst">{post.description}</p>}

              <div className="bl-meta">
                <span className="bl-meta__author">{post.author}</span>
                <span className="bl-meta__dot" aria-hidden="true" />
                <time dateTime={publishedAt}>{formatDate(publishedAt)}</time>
                <span className="bl-meta__dot" aria-hidden="true" />
                <span>{minutes} min read</span>
              </div>

              {post.tags.length > 0 && (
                <div className="bl-tags">
                  {post.tags.map(tag => <span key={tag} className="bl-tag">{tag}</span>)}
                </div>
              )}
            </header>

            <div className="bl-prose">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={buildComponents()}>
                {post.body}
              </ReactMarkdown>
            </div>
          </article>

          {others.length > 0 && (
            <aside className="bl-more" aria-labelledby="more-posts">
              <p className="bl-more__label" id="more-posts">Keep reading</p>
              <ul className="bl-more__list">
                {others.map(other => (
                  <li key={other.slug}>
                    <Link href={`/blog/${other.slug}`} className="bl-card">
                      <h3 className="bl-card__title">{other.title}</h3>
                      <p className="bl-card__desc">{other.description}</p>
                      {/* The listing payload carries no body, so there is no
                          reading estimate to show here — the date is the one
                          honest fact available without fetching each post. */}
                      {other.publishedAt && (
                        <p className="bl-card__meta">
                          <time dateTime={other.publishedAt}>{formatDate(other.publishedAt)}</time>
                        </p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
