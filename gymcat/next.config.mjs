export default {
  // Our own files live under /_gymcat, so a gym's custom website can use /_next on the same address.
  assetPrefix: '/_gymcat',
  serverExternalPackages: ['@electric-sql/pglite', 'postgres'],
  outputFileTracingIncludes: { '/api/**': ['./db/schema.sql'] },
  async headers() { return [{ source: '/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] }]; },
};
