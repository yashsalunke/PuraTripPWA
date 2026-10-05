// Runs before builds/deploys so the PWA update prompt can identify new assets.
import { readFile, writeFile } from 'node:fs/promises';

const versionSourcePath = 'src/config/appVersion.ts';
const versionManifestPath = 'public/app-version.json';
const today = new Date();
const datePart = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
const source = await readFile(versionSourcePath, 'utf8');
const currentMatch = source.match(/APP_VERSION\s*=\s*['"](\d{4}\.\d{2}\.\d{2})\.(\d+)['"]/);
if (!currentMatch) throw new Error(`Could not read APP_VERSION from ${versionSourcePath}`);
const nextNumber = currentMatch[1] === datePart ? Number(currentMatch[2]) + 1 : 1;
const nextVersion = `${datePart}.${nextNumber}`;
await writeFile(versionSourcePath, source.replace(currentMatch[0], `APP_VERSION = '${nextVersion}'`));
const manifest = JSON.parse(await readFile(versionManifestPath, 'utf8'));
manifest.version = nextVersion;
await writeFile(versionManifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`PuraTrip version bumped to ${nextVersion}`);
