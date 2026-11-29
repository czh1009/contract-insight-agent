/**
 * Main build orchestrator (cross-platform).
 *
 * Reproduces the shared steps that live in the platform shell scripts
 * (apps/electron/scripts/build-dmg.sh, build-linux.sh, build-win.ps1) using the
 * helpers in ./build/common.ts and the per-platform packagers in
 * ./build/{win32,darwin,linux}.ts.
 *
 * Usage:
 *   bun run scripts/build.ts [platform] [arch] [--upload] [--latest] [--script]
 *   bun run scripts/build.ts --platform=win32 --arch=x64
 *
 * platform: darwin | win32 | linux   (default: host)
 * arch:     x64 | arm64             (default: host)
 *
 * Flags:
 *   --upload   Upload the built artifact to S3 after packaging
 *   --latest   Also update electron/latest      (requires --upload)
 *   --script   Also upload install-app.sh        (requires --upload)
 *   -h, --help Show this help
 */

import { join } from 'path';
import type { Arch, BuildConfig, Platform } from './build/common';
import {
  loadEnvFile,
  cleanBuildArtifacts,
  installDependencies,
  downloadBun,
  downloadUv,
  copySDK,
  verifySDKCopy,
  copyRipgrep,
  copyInterceptor,
  copyInterceptorBundle,
  buildMcpServers,
  copySessionServer,
  copyFinanceFixtures,
  copyPiAgentServer,
  verifyMcpServersExist,
  buildWhatsAppWorker,
  buildElectronApp,
  createManifest,
  uploadToS3,
} from './build/common';
import { buildElectronAppWindows, packageWindows } from './build/win32';
import { packageDarwin } from './build/darwin';
import { packageLinux } from './build/linux';

const PLATFORMS: Platform[] = ['darwin', 'win32', 'linux'];
const ARCHES: Arch[] = ['x64', 'arm64'];

const ROOT_DIR = join(import.meta.dir, '..');
const ELECTRON_DIR = join(ROOT_DIR, 'apps', 'electron');

function printHelp(): void {
  console.log(`
Craft Agents build orchestrator

Usage:
  bun run scripts/build.ts [platform] [arch] [--upload] [--latest] [--script]
  bun run scripts/build.ts --platform=<p> --arch=<a>

Arguments:
  platform    darwin | win32 | linux   (default: host platform)
  arch        x64 | arm64              (default: host arch)

Flags:
  --upload    Upload built artifact to S3 (requires S3_VERSIONS_BUCKET_* env)
  --latest    Also update electron/latest   (requires --upload)
  --script    Also upload install-app.sh     (requires --upload)
  -h, --help  Show this help
`);
}

function hostPlatform(): Platform {
  const p = process.platform;
  if (p === 'darwin' || p === 'win32' || p === 'linux') return p;
  throw new Error(`Unsupported host platform: ${p}`);
}

function hostArch(): Arch {
  const a = process.arch;
  if (a === 'x64' || a === 'arm64') return a;
  throw new Error(`Unsupported host arch: ${a}`);
}

interface ParsedArgs {
  config: BuildConfig;
}

/**
 * Parse CLI arguments into a BuildConfig. When --help is present, prints help
 * and exits the process with code 0.
 */
function parseArgs(argv: string[]): ParsedArgs {
  let platform: Platform | undefined;
  let arch: Arch | undefined;
  let upload = false;
  let uploadLatest = false;
  let uploadScript = false;

  const positionals: string[] = [];

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') {
      printHelp();
      process.exit(0);
    }
    if (arg === '--upload') { upload = true; continue; }
    if (arg === '--latest') { uploadLatest = true; continue; }
    if (arg === '--script') { uploadScript = true; continue; }

    const platformEq = arg.match(/^--platform=(.+)$/);
    if (platformEq) {
      if (!PLATFORMS.includes(platformEq[1] as Platform)) {
        throw new Error(`Invalid --platform: ${platformEq[1]} (expected ${PLATFORMS.join('|')})`);
      }
      platform = platformEq[1] as Platform;
      continue;
    }
    const archEq = arg.match(/^--arch=(.+)$/);
    if (archEq) {
      if (!ARCHES.includes(archEq[1] as Arch)) {
        throw new Error(`Invalid --arch: ${archEq[1]} (expected ${ARCHES.join('|')})`);
      }
      arch = archEq[1] as Arch;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positionals.push(arg);
  }

  // Positionals: [platform] [arch]
  for (const value of positionals) {
    if (PLATFORMS.includes(value as Platform) && !platform) {
      platform = value as Platform;
    } else if (ARCHES.includes(value as Arch) && !arch) {
      arch = value as Arch;
    } else {
      throw new Error(`Unexpected argument: ${value}`);
    }
  }

  platform = platform ?? hostPlatform();
  arch = arch ?? hostArch();

  const config: BuildConfig = {
    platform,
    arch,
    upload,
    uploadLatest,
    uploadScript,
    rootDir: ROOT_DIR,
    electronDir: ELECTRON_DIR,
  };

  return { config };
}

async function buildElectronForPlatform(config: BuildConfig): Promise<void> {
  if (config.platform === 'win32') {
    await buildElectronAppWindows(config);
  } else {
    await buildElectronApp(config);
  }
}

async function packageForPlatform(config: BuildConfig): Promise<string> {
  switch (config.platform) {
    case 'win32':
      return packageWindows(config);
    case 'darwin':
      return packageDarwin(config);
    case 'linux':
      return packageLinux(config);
  }
}

async function main(): Promise<void> {
  const { config } = parseArgs(process.argv.slice(2));

  console.log(`=== Building Craft Agents (${config.platform}-${config.arch}) ===`);
  if (config.upload) {
    console.log('Will upload to S3 after build');
  }

  // 0. Load .env (signing / S3 credentials) if present
  await loadEnvFile(config);

  // 1. Clean previous build artifacts
  cleanBuildArtifacts(config);

  // 2. Install dependencies
  await installDependencies(config);

  // 3. Bundle runtime binaries (Bun + uv)
  await downloadBun(config);
  await downloadUv(config);

  // 4. Stage the Claude Agent SDK (core + native binary) and ripgrep
  copySDK(config);
  verifySDKCopy(config);
  copyRipgrep(config);

  // 5. Copy network interceptor sources (used by the Pi subprocess)
  copyInterceptor(config);

  // 6. Build helper subprocesses (Session MCP server, Pi agent server, WhatsApp worker)
  buildMcpServers(config);
  copySessionServer(config);
  copyFinanceFixtures(config);
  copyPiAgentServer(config);
  verifyMcpServersExist(config);
  buildWhatsAppWorker(config);

  // 7. Build the Electron app (main, preload, renderer, resources)
  await buildElectronForPlatform(config);
  copyInterceptorBundle(config);

  // 8. Package with electron-builder
  const artifact = await packageForPlatform(config);

  // 9. Create manifest.json for the upload script
  await createManifest(config);

  // 10. Upload to S3 (no-op unless --upload)
  await uploadToS3(config);

  console.log(`\n=== Done ===`);
  console.log(`Artifact: ${artifact}`);
}

main().catch((error) => {
  console.error(`\nBuild failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
