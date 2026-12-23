// @ts-check
import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';

// Two ways to build:
//  - Locally and on any static host: a plain static site (checkout sends order requests by email).
//  - On Netlify (it sets NETLIFY=true): the same static pages plus two server
//    routes, /api/checkout and /api/stripe-webhook, for Stripe payments.
// Nothing needs editing to go live: see docs/DEPLOY.md.
const onNetlify = !!process.env.NETLIFY;

/** Adds the payment routes only where there is a server to run them. */
const paymentRoutes = {
  name: 'dashlabs-payment-routes',
  hooks: {
    /** @param {{ injectRoute: (r: { pattern: string, entrypoint: string, prerender?: boolean }) => void }} o */
    'astro:config:setup': ({ injectRoute }) => {
      injectRoute({ pattern: '/api/checkout', entrypoint: './src/server-routes/api/checkout.ts', prerender: false });
      injectRoute({ pattern: '/api/stripe-webhook', entrypoint: './src/server-routes/api/stripe-webhook.ts', prerender: false });
    },
  },
};

export default defineConfig({
  // Astro 7's default ('jsx') drops the space where a line of text ends right before {a value} or
  // <strong>bold words</strong>, which glues words together. This keeps it, as plain HTML would.
  compressHTML: true,
  // The notes and logs contain no program code, so there is nothing to colour in.
  markdown: { syntaxHighlight: false },
  // Netlify provides URL (the site's main address) at build time.
  site: process.env.SITE_URL || process.env.URL || 'http://localhost:4321',
  ...(onNetlify ? { adapter: netlify(), integrations: [paymentRoutes] } : {}),
  vite: {
    // Pin Vite to this project's tsconfig (never one from a folder above it).
    tsconfig: './tsconfig.json',
    // Browsers from spring 2023 on. Without this list Astro assumes the very newest ones, and the CSS
    // shrinker then removes the -webkit- versions Safari needs (or keeps only those). With it, write
    // the plain property and the build adds what older browsers need.
    build: { target: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'] },
  },
  // Content-Security-Policy on every page: only this site's own scripts and
  // styles run (inline ones are allowed by exact hash, added by Astro at build).
  // Inline style="" attributes are allowed for the per-item colour variables.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self' mailto:", // (mailto: the order forms' fallback, see mailForm in src/data/site.ts)
      ],
      scriptDirective: { resources: ["'self'"] },
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
});
