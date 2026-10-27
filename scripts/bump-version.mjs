// Deployment scripts call this once; package.json remains the only version source.
import { readFile, writeFile } from 'node:fs/promises';
import { nextAppVersion } from './versioning.mjs';

const packagePath = new URL('../package.json', import.meta.url);
const lockPath = new URL('../package-lock.json', import.meta.url);
const [packageSource, lockSource] = await Promise.all([
  readFile(packagePath, 'utf8'),
  readFile(lockPath, 'utf8'),
]);
const packageJson = JSON.parse(packageSource);
const lockJson = JSON.parse(lockSource);
if (packageJson.version !== lockJson.version || packageJson.version !== lockJson.packages?.['']?.version) {
  throw new Error('Package and lockfile versions differ; reconcile them before bumping');
}

const nextVersion = nextAppVersion(packageJson.version);
packageJson.version = nextVersion;
lockJson.version = nextVersion;
lockJson.packages[''].version = nextVersion;

const serializeLike = (data, original) => {
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  return JSON.stringify(data, null, 2).replaceAll('\n', newline) + (original.endsWith('\n') ? newline : '');
};
await writeFile(packagePath, serializeLike(packageJson, packageSource));
await writeFile(lockPath, serializeLike(lockJson, lockSource));
console.log(`PuraTrip version bumped to ${nextVersion}`);
