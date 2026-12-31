// FILE: src/services/mcp/mcp-settings.js
// Addresses, scopes and lifetimes of the MCP connector.

import { PUBLIC_API_URL } from '../../env-email.js';

/** The OAuth issuer: the API's own origin, with no path and no trailing slash. */
export const MCP_ISSUER = new URL(PUBLIC_API_URL).origin;
/** The address users paste into Claude or ChatGPT. Tokens are only valid for it. */
export const MCP_RESOURCE_URL = `${MCP_ISSUER}/mcp`;
export const RESOURCE_METADATA_URL = `${MCP_ISSUER}/.well-known/oauth-protected-resource/mcp`;

export const MCP_SCOPES = Object.freeze({ READ: 'jobmesh.read', SAVE: 'jobmesh.save' });
export const ALL_MCP_SCOPES = Object.freeze(Object.values(MCP_SCOPES));

/** What each scope means, in the words of the consent page. */
export const SCOPE_DESCRIPTIONS = Object.freeze({
  [MCP_SCOPES.READ]: 'See how your resume matches a job, and see the jobs you applied to',
  [MCP_SCOPES.SAVE]: 'Save jobs to your JobMesh list',
});

export const CODE_LIFETIME_MILLISECONDS = 5 * 60_000;
export const ACCESS_TOKEN_LIFETIME_SECONDS = 60 * 60;
export const REFRESH_TOKEN_LIFETIME_MILLISECONDS = 60 * 86_400_000;
