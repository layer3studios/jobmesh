// FILE: src/app/(seeker)/blog/page.tsx
// Blog index: every published post, newest first, from /api/public/blog.
//
// The newest post leads at a larger size rather than sitting in a uniform
// stack. An index of identical rows gives a reader no reason to pick one, and
// the most recent guide is the one most likely to be worth their time.
// Styles live in styles/blog.css.
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '../../../components/schema/JsonLd';
import { getPublishedBlogPostsServer } from '../../../lib/server-api/blog';
import { buildBreadcrumbListSchema, buildItemListSchema } from '../../../lib/schema';
import { absoluteUrl } from '../../../lib/site-url';

const TITLE = 'Guides — tech job search advice for India';
const DESCRIPTION = 'Practical guides for finding tech jobs in India, written from our own index of live listings: what employers actually ask for, where the jobs are, and how to tell a real posting from a dead one.';

export const revalidate = 60;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl('/blog') },
  openGraph: { title: TITLE, description: DESCRIPTION, url: absoluteUrl('/blog'), type: 'website', locale: 'en_IN' },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default async function BlogIndex() {
  const posts = await getPublishedBlogPostsServer().catch(() => []);
  const [lead, ...rest] = posts;

  return (
    <main className="bl-page">
      <JsonLd schema={buildBreadcrumbListSchema([{ name: 'Blog', path: '/blog' }])} />
      <JsonLd schema={buildItemListSchema(posts.map(post => ({ path: `/blog/${post.slug}`, name: post.title })))} />

      <div className="bl-shell">
        {/* The grid's first column is the contents rail on an article page.
            Here it is empty, which keeps the text column in the same place
            when a reader moves between the index and a post. */}
        <div aria-hidden="true" />

        <div>
          <header className="bl-index__head">
            <p className="bl-head__eyebrow">JobMesh guides</p>
            <h1 className="font-display bl-index__title">Tech job search, with the numbers</h1>
            <p className="bl-index__sub">{DESCRIPTION}</p>
          </header>

          {posts.length === 0 ? (
            <div className="bl-empty">
              <p className="bl-empty__title">No guides published yet</p>
              <p style={{ margin: 0 }}>
                New guides land here as they are written.{' '}
                <Link href="/jobs">Browse live jobs</Link> in the meantime.
              </p>
            </div>
          ) : (
            <ul className="bl-index__list">
              {lead && (
                <li key={lead.slug}>
                  <Link href={`/blog/${lead.slug}`} className="bl-card bl-feature">
                    <h2 className="bl-card__title">{lead.title}</h2>
                    <p className="bl-card__desc">{lead.description}</p>
                    <p className="bl-card__meta">
                      <span>{lead.author}</span>
                      {lead.publishedAt && (
                        <>
                          <span className="bl-meta__dot" aria-hidden="true" />
                          <time dateTime={lead.publishedAt}>{formatDate(lead.publishedAt)}</time>
                        </>
                      )}
                    </p>
                  </Link>
                </li>
              )}
              {rest.map(post => (
                <li key={post.slug}>
                  <Link href={`/blog/${post.slug}`} className="bl-card">
                    <h2 className="bl-card__title">{post.title}</h2>
                    <p className="bl-card__desc">{post.description}</p>
                    <p className="bl-card__meta">
                      <span>{post.author}</span>
                      {post.publishedAt && (
                        <>
                          <span className="bl-meta__dot" aria-hidden="true" />
                          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                        </>
                      )}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <p style={{ marginTop: 40, fontSize: 15, color: 'var(--ink-muted)' }}>
            Ready to look? <Link href="/tech-jobs">Browse tech jobs by city and role</Link>.
          </p>
        </div>
      </div>
    </main>
  );
}
