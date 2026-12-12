// Forward ACME HTTP-01 challenges to the Setu origin over plain HTTP while
// letting static assets serve every other request unchanged.
const CHALLENGE_PREFIX = '/.well-known/acme-challenge/';
const CHALLENGE_HOSTS = new Set(['vyasa.site', 'www.vyasa.site']);
const ORIGIN_HOST = 'origin.vyasa.site';

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      CHALLENGE_HOSTS.has(url.hostname) &&
      url.pathname.startsWith(CHALLENGE_PREFIX)
    ) {
      url.protocol = 'http:';
      return fetch(new Request(url, request), {
        cf: {
          resolveOverride: ORIGIN_HOST,
          cacheTtl: 0,
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};

export default worker;
