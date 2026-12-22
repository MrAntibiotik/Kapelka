// Лише для локальної перевірки: ключі anon і service_role, підписані локальним секретом.
import crypto from 'node:crypto';
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function sign(role, secret) {
  const h = b({ alg: 'HS256', typ: 'JWT' }), p = b({ role, iss: 'supabase-local', iat: 1700000000, exp: 2000000000 });
  return `${h}.${p}.${crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')}`;
}
if (process.argv[2]) console.log(sign(process.argv[2], process.argv[3]));
