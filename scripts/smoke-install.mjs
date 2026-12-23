import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { nativePackages, selectNativePackage } from './native-packages.mjs';

const repoRoot = process.cwd();
const tempDir = mkdtempSync(join(tmpdir(), 'http3-smoke-install-'));
const manifest = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
function run(command, args, cwd = tempDir, env = process.env) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
function pack(directory, name) {
  const output = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', tempDir], directory));
  const metadata = Array.isArray(output) ? output[0] : output[name] ?? output;
  return { ...metadata, tarball: join(tempDir, metadata.filename) };
}
try {
  const root = pack(repoRoot, manifest.name);
  assert.ok(root.files.every(f => !f.path.endsWith('.node')), 'root tarball must not duplicate native binaries');
  assert.ok(root.files.every(f => !/^(docs|examples)\//u.test(f.path)), 'docs and examples belong in the repository');
  assert.ok(root.files.some(f => f.path === 'bin/http3.cjs'), 'dev-cert CLI missing');
  const native = selectNativePackage(nativePackages(repoRoot));
  const artifacts = [root.tarball];
  let env = { ...process.env, NAPI_RS_ENFORCE_VERSION_CHECK: '1' };
  if (native) {
    const stage = mkdtempSync(join(tempDir, 'native-'));
    writeFileSync(join(stage, 'package.json'), JSON.stringify(native.pkg));
    copyFileSync(join(repoRoot, native.pkg.main), join(stage, native.pkg.main));
    artifacts.push(pack(stage, native.pkg.name).tarball);
  } else {
    // A custom source-built target can still use the documented override.
    const binary = join(repoRoot, `http3.${process.platform}-${process.arch}.node`);
    assert.ok(existsSync(binary), `No published sidecar or source-built override for ${process.platform}-${process.arch}`);
    env.NAPI_RS_NATIVE_LIBRARY_PATH = binary;
    console.log(`Testing source-built native override: ${binary}`);
  }
  writeFileSync(join(tempDir, 'package.json'), JSON.stringify({ private: true }));
  run('npm', ['install', '--include=optional', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false', ...artifacts]);
  const installedRoot = join(tempDir, 'node_modules/@currentspace/http3');
  const output = run(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const {createRequire} = require('node:module');
    const {join} = require('node:path');
    const {readdirSync} = require('node:fs');
    const pkg = require('@currentspace/http3');
    for (const key of ['createSecureServer','createQuicServer','connectQuic','createSseStream','loadTlsOptionsFromAwsEnv','createNodeServerFactory','createExpressHandler','listenNest','proxy','createDevTls']) assert.equal(typeof pkg[key], 'function', key);
    assert.equal(typeof require('@currentspace/http3/node').createNodeServerFactory, 'function');
    assert.equal(typeof require('@currentspace/http3/express').createExpressHandler, 'function');
    const wasm = require('@currentspace/http3/wasm');
    assert.equal(pkg.WasmMemoryError, wasm.WasmMemoryError);
    const memoryError = new pkg.WasmMemoryError(1024);
    assert.equal(memoryError.code, pkg.ERR_HTTP3_WASM_MEMORY_LIMIT);
    assert.equal(memoryError.code, wasm.ERR_HTTP3_WASM_MEMORY_LIMIT);
    assert.equal(memoryError.requestedBytes, 1024);
    assert.equal(pkg.RequestBodyTooLargeError, require('@currentspace/http3/fetch').RequestBodyTooLargeError);
    assert.equal(pkg.RequestBodyTooLargeError, require('@currentspace/http3/h3').RequestBodyTooLargeError);
    const root = ${JSON.stringify(installedRoot)};
    assert.ok(readdirSync(root).every(f => !f.endsWith('.node')));
    const binding = require(join(root, 'index.js'));
    assert.equal(typeof binding.NativeWorkerServer, 'function');
    ${native ? `const resolved = createRequire(join(root, 'index.js')).resolve(${JSON.stringify(native.pkg.name)}); assert.ok(resolved.includes(${JSON.stringify(native.pkg.name)}));` : ''}
    console.log('Packed install loaded the native binding and Node/Express exports on ' + process.version);
  `], tempDir, env);
  process.stdout.write(output);
  // Compile a consumer against the installed tarball, not source aliases.
  const require = createRequire(import.meta.url);
  const compilers = ['typescript', 'typescript7'].map(name => {
    const path = require.resolve(`${name}/package.json`);
    const { bin, version } = JSON.parse(readFileSync(path, 'utf8'));
    return { version, path: resolve(path, '..', bin.tsc ?? bin.tsc6) };
  });
  function compileInstalledTypes(moduleResolution, description) {
    for (const compiler of compilers) {
      // TypeScript 7 removed the legacy Node resolver.
      if (moduleResolution === 'node' && !compiler.version.startsWith('6.')) continue;
      run(process.execPath, [compiler.path, '-p', 'tsconfig.json']);
      console.log(`TypeScript ${compiler.version}: ${description}`);
    }
  }
  copyFileSync(join(repoRoot, 'scripts/fixtures/installed-consumer.ts'), join(tempDir, 'consumer.ts'));
  for (const [moduleResolution, module] of [['node', 'CommonJS'], ['node16', 'Node16'], ['nodenext', 'NodeNext'], ['bundler', 'ESNext']]) {
    writeFileSync(join(tempDir, 'tsconfig.json'), JSON.stringify({ compilerOptions: {
      moduleResolution, module, target: 'ES2022', strict: true, noEmit: true,
      skipLibCheck: false, ...(moduleResolution === 'node' && { ignoreDeprecations: '6.0' }),
      typeRoots: [resolve(repoRoot, 'node_modules/@types')], types: ['node'],
    }, files: ['consumer.ts'] }));
    compileInstalledTypes(moduleResolution, `installed Node declarations resolve with ${moduleResolution}`);
  }
  copyFileSync(join(repoRoot, 'scripts/fixtures/installed-worker-consumer.ts'), join(tempDir, 'worker.ts'));
  for (const condition of ['workerd', 'worker']) {
    for (const [moduleResolution, module] of [['nodenext', 'NodeNext'], ['bundler', 'ESNext']]) {
      writeFileSync(join(tempDir, 'tsconfig.json'), JSON.stringify({ compilerOptions: {
        moduleResolution, module, customConditions: [condition], target: 'ES2022',
        lib: ['ES2022', 'WebWorker'], types: [], strict: true, noEmit: true, skipLibCheck: false,
      }, files: ['worker.ts'] }));
      compileInstalledTypes(moduleResolution, `installed ${condition} declarations resolve with ${moduleResolution} and no Node types`);
    }
    run(process.execPath, [`--conditions=${condition}`, '-e', `
      const assert = require('node:assert/strict');
      const wasm = require('@currentspace/http3/wasm');
      assert.equal(typeof wasm.createUnavailableDatagramTransport, 'function');
      assert.equal(typeof wasm.WasmH3ServerEventLoop, 'function');
      assert.equal(typeof wasm.WasmQuicServerEventLoop, 'function');
      assert.equal(wasm.connectNodeUdp, undefined);
      assert.equal(wasm.bindNodeUdpServer, undefined);
      assert.equal(wasm.loadHttp3WasmCoreFromFile, undefined);
      // Native-only CI jobs build the JS entry points without the WASI SDK.
      if (${existsSync(join(repoRoot, 'dist/wasm/http3_client.wasm'))}) {
        const path = require.resolve('@currentspace/http3/wasm/http3_client.wasm');
        const module = new WebAssembly.Module(require('node:fs').readFileSync(path));
        assert.equal(typeof wasm.loadHttp3WasmCore({ module }).exports.hs_new, 'function');
      }
      const error = new wasm.WasmMemoryError(17);
      assert.equal(error.code, wasm.ERR_HTTP3_WASM_MEMORY_LIMIT);
      assert.equal(error.requestedBytes, 17);
      assert.ok(!Object.keys(require.cache).some(path => /node-udp|node-core-loader/.test(path)));
    `]);
  }
  console.log(`Root package: ${root.size} packed bytes, ${root.unpackedSize} unpacked bytes; no bundled native binaries.`);
  process.stdout.write(run(process.execPath, [join(installedRoot, 'bin/http3.cjs'), '--help']));
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
