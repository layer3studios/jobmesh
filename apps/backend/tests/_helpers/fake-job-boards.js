// FILE: tests/_helpers/fake-job-boards.js
// A local stand-in for every public job board. The scraper talks to its sources
// with node-fetch, which calls https.request at request time, so redirecting that
// one function sends real HTTP to a local server: statuses, broken bodies and
// stalled responses all behave as they would against the live board, and no test
// can reach the internet by accident.

import http from 'node:http';
import https from 'node:https';

const BOARD_HOST_HEADER = 'x-board-host';

/** Start the server. `respond({ host, path, method, body })` returns { status, headers, json, text, isStalled }. */
export async function startFakeJobBoards() {
  const requests = [];
  let respond = () => ({ status: 404 });

  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const boardRequest = {
        host: request.headers[BOARD_HOST_HEADER],
        path: request.url,
        method: request.method,
        body: Buffer.concat(chunks).toString(),
      };
      requests.push(boardRequest);
      const { status = 200, headers = {}, json, text, isStalled = false } = respond(boardRequest) ?? { status: 404 };
      response.writeHead(status, { 'Content-Type': json === undefined ? 'text/plain' : 'application/json', ...headers });
      if (isStalled) { response.write('{'); return; } // headers arrive, the body never ends
      response.end(json === undefined ? (text ?? '') : JSON.stringify(json));
    });
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });

  const originalRequest = https.request;
  https.request = (options) => http.request({
    host: '127.0.0.1',
    port: server.address().port,
    path: options.path,
    method: options.method,
    headers: { ...options.headers, [BOARD_HOST_HEADER]: options.hostname || options.host },
  });

  return {
    requests,
    setResponder(nextRespond) { respond = nextRespond; requests.length = 0; },
    async stop() {
      https.request = originalRequest;
      server.closeAllConnections();
      await new Promise((resolve) => { server.close(resolve); });
    },
  };
}

/** Replace a source's company list in place, so a test reads a handful of boards. */
export function useCompanies(companyList, ...companies) {
  companyList.splice(0, companyList.length, ...companies);
}
