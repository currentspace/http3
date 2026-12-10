import { copyFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseNpmDistTags } from './npm-dist-tags.mjs';
import { parseNpmPackMetadata } from './npm-pack-metadata.mjs';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

function parseArgs(argv) {
  const options = new Map();
  const flags = new Set();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--') && arg.includes('=')) {
      const [key, value] = arg.split(/=(.*)/su, 2);
      options.set(key, value);
      continue;
    }
    if (arg.startsWith('--')) {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        options.set(arg, next);
        i += 1;
      } else {
        flags.add(arg);
      }
    }
  }

  return { options, flags };
}

function run(command, args, options = {}) {
  const {
    cwd = ROOT_DIR,
    capture = false,
    env = {},
    allowFailure = false,
  } = options;

  const result = spawnSync(command, args, {
    cwd,
    env: {
      ...process.env,
      ...env,
    },
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
  });

  if (result.error) {
    throw result.error;
  }

  if (!allowFailure && result.status !== 0) {
    const details = capture
      ? `\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`
      : '';
    throw new Error(`Command failed: ${command} ${args.join(' ')}${details}`);
  }

  return result;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function sleep(ms) {
  Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
}

function discoverNativePackages() {
  const npmDir = join(ROOT_DIR, 'npm');
  if (!existsSync(npmDir)) {
    return [];
  }

  return readdirSync(npmDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(npmDir, entry.name, 'package.json')))
    .map((entry) => {
      const directory = join(npmDir, entry.name);
      const manifestPath = join(directory, 'package.json');
      const manifest = readJson(manifestPath);
      if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') {
        throw new Error(`Invalid package manifest: ${manifestPath}`);
      }
      if (typeof manifest.main !== 'string' || !manifest.main.endsWith('.node')) {
        throw new Error(`Native package ${manifest.name} is missing a .node main entry`);
      }

      return {
        directory,
        manifestPath,
        name: manifest.name,
        version: manifest.version,
        binaryName: manifest.main,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

function npmViewJson(spec, field) {
  const result = run('npm', ['view', spec, field, '--json'], {
    capture: true,
    allowFailure: true,
  });

  if (result.status === 0) {
    const text = result.stdout.trim();
    return text.length > 0 ? JSON.parse(text) : null;
  }

  if (/E404|404 Not Found/u.test(result.stderr)) {
    return null;
  }

  throw new Error(
    `Failed to query npm for ${spec} ${field}:\n${result.stderr || result.stdout}`,
  );
}

function assertVersionNotPublished(name, version) {
  const published = npmViewJson(`${name}@${version}`, 'version');
  if (published !== null) {
    throw new Error(`Refusing to publish ${name}@${version}; that version already exists on npm.`);
  }
}

function buildRootPackage() {
  console.log('Building root dist/ output for publish');
  run('npm', ['run', 'build:dist']);
}

function packMetadata(directory) {
  const result = run('npm', ['pack', '--dry-run', '--json'], {
    cwd: directory,
    capture: true,
  });
  const { name } = readJson(join(directory, 'package.json'));
  return parseNpmPackMetadata(result.stdout, name);
}

function packagedFiles(directory) {
  const metadata = packMetadata(directory);
  if (!Array.isArray(metadata.files)) {
    throw new Error(`Could not determine packed files for ${directory}`);
  }
  return new Set(
    metadata.files
      .map((entry) => entry?.path)
      .filter((value) => typeof value === 'string'),
  );
}

function assertNativePackageLayout(pkg) {
  const files = packagedFiles(pkg.directory);
  if (!files.has(pkg.binaryName)) {
    throw new Error(`Native package ${pkg.name} is missing ${pkg.binaryName} from its npm tarball.`);
  }
}

function assertRootPackageLayout(rootManifest, nativePackages) {
  const files = packagedFiles(ROOT_DIR);
  const requiredFiles = [
    'dist/index.js',
    'dist/index.d.ts',
    'dist/fetch-adapter.js',
    'dist/fetch-adapter.d.ts',
    'dist/sse.js',
    'dist/eventsource.js',
    // wasm runtime (docs/WASM_CLIENT_PLAN.md D3): the compiled artifact plus
    // its two foundational TS-compiled entries (loader + host-agnostic WASI
    // shim). A missing wasm binary here means either build:wasm never ran
    // before publish, or the dist/wasm-wiped-by-build:dist packaging
    // regression (see scripts/clean-dist.mjs) came back — fail the publish
    // the same way a missing native binary already does, rather than
    // shipping a silently incomplete release.
    'dist/wasm/http3_client.wasm',
    'dist/wasm/core-loader.js',
    'dist/wasm/wasi-shim.js',
    // Phase 5 (docs/WASM_CLIENT_PLAN.md §9): these two are the actual
    // `"./wasm"` package export targets (`default` and `workerd`/`worker`
    // conditions respectively, package.json) — unlike the three files
    // above (representative internals), a missing one of these means the
    // export literally fails to resolve for a real consumer.
    'dist/wasm/index.js',
    'dist/wasm/index.d.ts',
    'dist/wasm/index.workerd.js',
    'dist/wasm/index.workerd.d.ts',
    'index.js',
    'index.d.ts',
    'bin/http3.cjs',
  ];
  const unwanted = [...files].filter(file => file.endsWith('.node') || /^(docs|examples)\//u.test(file));
  if (unwanted.length) throw new Error(`Root tarball contains redundant files: ${unwanted.join(', ')}`);
  for (const pkg of nativePackages) {
    if (rootManifest.optionalDependencies?.[pkg.name] !== pkg.version) throw new Error(`Missing matching optional native package: ${pkg.name}`);
  }
  const missing = requiredFiles.filter((file) => !files.has(file));
  if (missing.length > 0) {
    throw new Error(
      `Root package ${rootManifest.name}@${rootManifest.version} is missing required published files: `
      + missing.join(', '),
    );
  }
}

function verifyDistTag(name, version, distTag) {
  // npm can accept a publish several minutes before processing and CDN
  // propagation expose the new version. Do not mistake that delay for a failed upload.
  const maxAttempts = 120;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const report = npmViewJson(name, 'dist-tags');
    const tags = report === null ? null : parseNpmDistTags(report, name);
    if (tags && tags[distTag] === version) {
      return;
    }
    if (attempt < maxAttempts - 1) {
      sleep(5000);
    } else {
      throw new Error(
        `npm dist-tag verification failed for ${name}: expected ${distTag} -> ${version}, got ${JSON.stringify(tags)}`,
      );
    }
  }
}

function publishPackage(directory, distTag, dryRun, provenance, ignoreScripts = false) {
  const args = ['publish', '--tag', distTag, '--access', 'public'];
  if (provenance) {
    args.push('--provenance');
  }
  if (ignoreScripts) {
    args.push('--ignore-scripts');
  }
  if (dryRun) {
    args.push('--dry-run');
  }

  run('npm', args, { cwd: directory });
}

function shouldMirrorCanary(distTag) {
  return distTag === 'latest'
    && process.env.HTTP3_MIRROR_CANARY_ON_LATEST !== '0'
    && typeof process.env.NPM_TOKEN === 'string'
    && process.env.NPM_TOKEN.length > 0;
}

function npmAuthToken() {
  return process.env.NPM_TOKEN || process.env.NODE_AUTH_TOKEN || '';
}

function updateDistTag(name, version, distTag, dryRun) {
  console.log(`${dryRun ? 'Dry-running' : 'Updating'} npm dist-tag ${name}: ${distTag} -> ${version}`);
  if (dryRun) {
    return;
  }

  run('npm', ['dist-tag', 'add', `${name}@${version}`, distTag], {
    env: {
      NODE_AUTH_TOKEN: npmAuthToken(),
    },
  });
}

const { options, flags } = parseArgs(process.argv.slice(2));
const distTag = options.get('--dist-tag') ?? process.env.HTTP3_DIST_TAG ?? 'latest';
const dryRun = flags.has('--dry-run') || process.env.HTTP3_DRY_RUN === '1';
const provenance = process.env.GITHUB_ACTIONS === 'true';
const mirrorCanary = shouldMirrorCanary(distTag);

const rootManifestPath = join(ROOT_DIR, 'package.json');
const rootManifest = readJson(rootManifestPath);
if (typeof rootManifest.name !== 'string' || typeof rootManifest.version !== 'string') {
  throw new Error(`Invalid root package manifest: ${rootManifestPath}`);
}

console.log(`Publishing release packages for ${rootManifest.name}@${rootManifest.version}`);
console.log(`Mode: ${dryRun ? 'dry-run' : 'publish'}; npm dist-tag: ${distTag}`);
if (mirrorCanary) {
  console.log('Latest release mode: canary dist-tags will be mirrored to this version.');
} else if (distTag === 'latest' && process.env.HTTP3_MIRROR_CANARY_ON_LATEST !== '0') {
  console.log('Latest release mode: canary dist-tag mirror skipped because NPM_TOKEN is unavailable.');
}

run(process.execPath, [join(ROOT_DIR, 'scripts', 'verify-prebuilds.mjs')]);

const nativePackages = discoverNativePackages();
for (const pkg of nativePackages) {
  if (pkg.version !== rootManifest.version) {
    throw new Error(
      `Version mismatch: ${pkg.name} is ${pkg.version} but root package is ${rootManifest.version}`,
    );
  }

  const sourceBinary = join(ROOT_DIR, pkg.binaryName);
  if (!existsSync(sourceBinary)) {
    throw new Error(`Missing prebuild artifact required for ${pkg.name}: ${pkg.binaryName}`);
  }
  copyFileSync(sourceBinary, join(pkg.directory, pkg.binaryName));
}

buildRootPackage();

for (const pkg of nativePackages) {
  assertNativePackageLayout(pkg);
}

assertRootPackageLayout(rootManifest, nativePackages);

const packagesToPublish = [
  ...nativePackages,
  {
    directory: ROOT_DIR,
    name: rootManifest.name,
    version: rootManifest.version,
  },
];

for (const pkg of packagesToPublish) {
  assertVersionNotPublished(pkg.name, pkg.version);
}

for (const pkg of nativePackages) {
  console.log(`${dryRun ? 'Dry-running' : 'Publishing'} native package ${pkg.name}@${pkg.version}`);
  publishPackage(pkg.directory, distTag, dryRun, provenance);
}

console.log(`${dryRun ? 'Dry-running' : 'Publishing'} root package ${rootManifest.name}@${rootManifest.version}`);
publishPackage(ROOT_DIR, distTag, dryRun, provenance, true);

if (!dryRun) {
  for (const pkg of packagesToPublish) {
    verifyDistTag(pkg.name, pkg.version, distTag);
  }
}

if (mirrorCanary) {
  for (const pkg of packagesToPublish) {
    updateDistTag(pkg.name, pkg.version, 'canary', dryRun);
  }

  if (!dryRun) {
    for (const pkg of packagesToPublish) {
      verifyDistTag(pkg.name, pkg.version, 'canary');
    }
  }
}

console.log(
  `${dryRun ? 'Dry-run completed' : 'Publish completed'} for ${packagesToPublish.length} package(s).`,
);
