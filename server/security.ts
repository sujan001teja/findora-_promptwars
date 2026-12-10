import crypto from 'node:crypto';

export type SecurityEnvironment = Record<string, string | undefined>;

export function getSessionSecret(env: SecurityEnvironment): string {
  const configured = env.SESSION_SECRET?.trim();
  if (configured) {
    if (configured.length < 32) {
      throw new Error('SESSION_SECRET must contain at least 32 characters.');
    }
    return configured;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET must be configured in production.');
  }
  return crypto.randomBytes(32).toString('hex');
}

function parseConfiguredOrigins(value: string | undefined, variable: string): string[] {
  if (!value?.trim()) return [];
  return value.split(',').map((rawOrigin) => {
    const origin = rawOrigin.trim();
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`${variable} contains an invalid origin.`);
    }
    if (parsed.origin !== origin || parsed.username || parsed.password) {
      throw new Error(`${variable} entries must be origins without paths or credentials.`);
    }
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && parsed.hostname === 'localhost') && !(parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1')) {
      throw new Error(`${variable} entries must use HTTPS, except localhost development origins.`);
    }
    return parsed.origin;
  });
}

export function getAllowedOrigins(env: SecurityEnvironment): Set<string> {
  const isProduction = env.NODE_ENV === 'production';
  const allowedOrigins = parseConfiguredOrigins(env.ALLOWED_ORIGINS, 'ALLOWED_ORIGINS');
  const appUrl = parseConfiguredOrigins(env.APP_URL, 'APP_URL');

  if (isProduction && allowedOrigins.length === 0) {
    throw new Error('ALLOWED_ORIGINS must explicitly list production frontend origins.');
  }

  const allOrigins = [...allowedOrigins, ...appUrl];
  if (isProduction && allOrigins.some((origin) => origin.startsWith('http://'))) {
    throw new Error('Production CORS origins must use HTTPS.');
  }

  if (!isProduction) {
    allOrigins.push('http://localhost:3000', 'http://127.0.0.1:3000');
  }

  return new Set(allOrigins);
}

export function isAllowedOrigin(origin: string, allowedOrigins: ReadonlySet<string>): boolean {
  return allowedOrigins.has(origin);
}
