// FILE: src/services/mcp/mcp-auth-challenge.js
// How the server asks an app to sign the user in. Claude looks for HTTP 401 with this
// header; ChatGPT looks for the same text in the tool result's _meta. Both are sent.

import { ALL_MCP_SCOPES, RESOURCE_METADATA_URL } from './mcp-settings.js';

/** The WWW-Authenticate value. `scope` is what the refused call needs. */
export function buildChallenge({ errorCode, description, scope = ALL_MCP_SCOPES.join(' ') }) {
  return [
    `Bearer resource_metadata="${RESOURCE_METADATA_URL}"`, `scope="${scope}"`,
    ...(errorCode ? [`error="${errorCode}"`, `error_description="${description}"`] : []),
  ].join(', ');
}

export function buildSignInMeta(scope, isSignedIn) {
  const challenge = buildChallenge({
    errorCode: isSignedIn ? 'insufficient_scope' : 'invalid_token',
    description: 'Connect your JobMesh account to continue', scope: isSignedIn ? scope : undefined,
  });
  return { 'mcp/www_authenticate': [challenge] };
}
