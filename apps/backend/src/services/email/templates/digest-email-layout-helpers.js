// FILE: src/services/email/templates/digest-email-layout-helpers.js
// The shell for emails that are a list of jobs: alerts and reminders. Same rules as
// email-layout-helpers (tables, inline CSS, no images, always html AND text), but one
// fluid column that is at most 560px wide, so a phone shows it at full size. The
// fixed-width table inside the [if mso] comments is only for Outlook on Windows,
// which ignores max-width.
//
// Everything passed in is plain text and is escaped here. Job titles and company
// names come from other people's websites.

import { escapeHtml } from './email-layout-helpers.js';

const FONT_STACK = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const INK = '#111827';
const MUTED = '#6b7280';
const LINE = '#e5e7eb';

const text = (value, { size = 15, color = INK, weight = 'normal', margin = '0' } = {}) => (
  `<p style="margin:${margin};font-family:${FONT_STACK};font-size:${size}px;line-height:1.5;`
  + `font-weight:${weight};color:${color};">${escapeHtml(value)}</p>`
);

function renderItem({ title, url, detailLines = [] }) {
  const details = detailLines.filter(Boolean)
    .map((line) => text(line, { size: 14, color: MUTED, margin: '2px 0 0 0' })).join('');
  return `<tr><td style="padding:14px 0;border-top:1px solid ${LINE};">`
    + `<a href="${escapeHtml(url)}" style="font-family:${FONT_STACK};font-size:16px;line-height:1.4;font-weight:600;`
    + `color:${INK};text-decoration:underline;">${escapeHtml(title)}</a>${details}</td></tr>`;
}

function renderSection({ title, items }) {
  const heading = title ? text(title, { size: 13, color: MUTED, weight: '600', margin: '20px 0 8px 0' }) : '';
  return `${heading}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">`
    + `${items.map(renderItem).join('')}</table>`;
}

function renderButton({ label, url }) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 0;"><tr>`
    + `<td bgcolor="${INK}" style="background-color:${INK};border-radius:8px;">`
    + `<a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 24px;font-family:${FONT_STACK};`
    + `font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;
}

function renderFooter({ footerLines, footerLinks }) {
  const links = footerLinks.map(({ label, url }) => (
    `<a href="${escapeHtml(url)}" style="font-family:${FONT_STACK};font-size:13px;line-height:2;color:${MUTED};">`
    + `${escapeHtml(label)}</a>`)).join('<br>');
  return footerLines.map((line) => text(line, { size: 13, color: MUTED, margin: '0 0 4px 0' })).join('') + links;
}

/** The HTML version. sections: [{ title, items: [{ title, url, detailLines }] }] */
export function renderDigestHtml({
  previewText, headingText, introText, sections, button, footerLines = [], footerLinks = [],
}) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + `<title>${escapeHtml(headingText)}</title></head>`
    + '<body style="margin:0;padding:0;background-color:#f3f4f6;">'
    + `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(previewText)}</div>`
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f4f6"><tr>'
    + '<td align="center" style="padding:16px 8px;">'
    + '<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" '
    + 'style="max-width:560px;background-color:#ffffff;border-radius:12px;"><tr>'
    + '<td align="left" style="padding:28px 20px;">'
    + text('JobMesh', { size: 14, color: MUTED, weight: '600', margin: '0 0 16px 0' })
    + `<h1 style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:22px;line-height:1.3;color:${INK};">${escapeHtml(headingText)}</h1>`
    + (introText ? text(introText, { color: MUTED, margin: '0 0 16px 0' }) : '')
    + sections.filter((section) => section.items.length > 0).map(renderSection).join('')
    + (button ? renderButton(button) : '')
    + `<div style="margin-top:28px;padding-top:16px;border-top:1px solid ${LINE};">`
    + `${renderFooter({ footerLines, footerLinks })}</div>`
    + '</td></tr></table>'
    + '<!--[if mso]></td></tr></table><![endif]-->'
    + '</td></tr></table></body></html>';
}

/** The plain-text version: the same content in the same order. */
export function renderDigestText({
  headingText, introText, sections, button, footerLines = [], footerLinks = [],
}) {
  const lines = [headingText, ''];
  if (introText) lines.push(introText, '');
  for (const section of sections.filter((candidate) => candidate.items.length > 0)) {
    if (section.title) lines.push(section.title.toUpperCase(), '');
    for (const item of section.items) {
      lines.push(item.title, ...(item.detailLines ?? []).filter(Boolean), item.url, '');
    }
  }
  if (button) lines.push(`${button.label}: ${button.url}`, '');
  lines.push('--', ...footerLines, ...footerLinks.map(({ label, url }) => `${label}: ${url}`));
  return `${lines.join('\n').trim()}\n`;
}
