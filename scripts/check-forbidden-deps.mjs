// Fails when a forbidden technology appears anywhere in the installed dependency tree.
import { readFileSync } from 'node:fs';

const FORBIDDEN = [
  /^keycloak/, /keycloak-connect/, /^@keycloak\//,
  /^prisma$/, /^@prisma\//,
  /^@tanstack\/react-query/, /^@tanstack\/query/, /^react-query$/,
  /^class-validator$/, /^class-transformer$/,
];
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)));
const hits = Object.keys(lock.packages ?? {})
  .map((path) => path.replace(/^.*node_modules\//, ''))
  .filter((name) => name && FORBIDDEN.some((re) => re.test(name)));
if (hits.length) {
  console.error(`Forbidden dependencies found: ${[...new Set(hits)].join(', ')}`);
  process.exit(1);
}
console.log('No forbidden dependencies found.');
