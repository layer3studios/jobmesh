// FILE: src/components/seeker/account/AssistantGuide.tsx
// How to add JobMesh to Claude or ChatGPT. Both change their menus often, so each
// guide stays short and links to the official help page.
import { API_ORIGIN } from '../../../lib/api-base';
import { getSeekerUrl } from '../../../lib/subdomain-urls';
import { BRAND } from '../../../theme/brand';
import CopyButton from '../common/CopyButton';

/** The address an assistant connects to. */
export const ASSISTANT_ADDRESS = `${API_ORIGIN || getSeekerUrl()}/mcp`;

const ASSISTANTS = [
  {
    name: 'Claude', helpUrl: 'https://support.claude.com/en/articles/11175166',
    steps: ['Open Settings, then Connectors.', 'Choose “Add custom connector” and paste the address.', `Connect, and sign in to ${BRAND.appName} when asked.`],
    note: 'On a Team or Enterprise plan, an owner adds it first.',
  },
  {
    name: 'ChatGPT', helpUrl: 'https://help.openai.com/en/articles/12584461',
    steps: ['On the web, open Settings and find Apps or Plugins.', 'Add a custom MCP server and paste the address.', `Connect, and sign in to ${BRAND.appName} when asked.`],
    note: 'Not every plan can add one, and a workspace admin may have to allow it.',
  },
];

const ABILITIES = [
  { title: 'Without signing in', text: 'Search jobs, open a job, list companies.' },
  { title: 'When you allow reading', text: 'Match your resume to a job and list your applications.' },
  { title: 'When you allow saving', text: 'Save a job to your list. It never applies for you.' },
];

export default function AssistantGuide() {
  return (
    <div className="ct-form" style={{ gap: 24, paddingTop: 18 }}>
      <div className="ct-box">
        <p className="ct-note">The address to paste</p>
        <div className="ct-row__actions" style={{ justifyContent: 'space-between' }}>
          <code style={{ overflowWrap: 'anywhere', color: 'var(--ink)' }}>{ASSISTANT_ADDRESS}</code>
          <CopyButton text={ASSISTANT_ADDRESS} label="Copy address" />
        </div>
      </div>
      <div className="ct-form__pair" style={{ gap: 24 }}>
        {ASSISTANTS.map(({ name, helpUrl, steps, note }) => (
          <section key={name}>
            <h3 className="ct-row__title">In {name}</h3>
            <ol className="ct-row__text" style={{ margin: '8px 0', paddingLeft: 20, listStyle: 'decimal', display: 'grid', gap: 4 }}>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
            <p className="ct-note">{note} <a href={helpUrl} target="_blank" rel="noopener noreferrer">{name} help</a></p>
          </section>
        ))}
      </div>
      <section>
        <p className="jb-section__label">What it can do</p>
        <ul className="ct-list">{ABILITIES.map(({ title, text }) => <li key={title} className="ct-row__text" style={{ padding: '4px 0' }}><b style={{ color: 'var(--ink)' }}>{title}.</b> {text}</li>)}</ul>
        <p className="ct-note" style={{ marginTop: 8 }}>Your notes, contact details and the text of your resume are never sent.</p>
      </section>
    </div>
  );
}
