import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

type Env = Record<string, string | undefined>

export interface PlaywrightEnvSetup {
  /** First usable vendor JSON found in the host's standard EGL paths. */
  hostVendorJson: string | null
  /** Dependency root used for fallback discovery, if any. */
  fallbackRoot: string | null
  /** Vendor JSON selected from the fallback root. */
  vendorJson: string | null
  /** Library directories added to LD_LIBRARY_PATH when it is unset. */
  libraryDirs: string[]
  /** Fontconfig file added to FONTCONFIG_FILE when it is unset. */
  fontConfigFile: string | null
  /** Environment variable names this call filled. */
  changed: string[]
}

function isUnset(env: Env, key: string): boolean {
  const value = env[key]
  return value === undefined || value.trim() === ''
}

function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory()
  } catch {
    return false
  }
}

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

function readDir(target: string): string[] {
  try {
    return fs.readdirSync(target).sort()
  } catch {
    return []
  }
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    if (seen.has(value)) continue
    seen.add(value)
    result.push(value)
  }
  return result
}

function splitPathList(value: string | undefined): string[] {
  if (value === undefined || value.trim() === '') return []
  return value
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

function joinRoot(root: string, relative: string): string {
  return root === path.sep ? path.join(path.sep, relative) : path.join(root, relative)
}

/** Existing library directories under one root, architecture dirs first. */
function libraryDirsForRoot(root: string): string[] {
  const archDirs: string[] = []
  const baseDirs: string[] = []
  for (const relative of ['usr/lib', 'lib', 'usr/lib64', 'lib64']) {
    const base = joinRoot(root, relative)
    if (!isDirectory(base)) continue
    baseDirs.push(base)
    for (const entry of readDir(base)) {
      if (!entry.includes('-linux-gnu')) continue
      const candidate = path.join(base, entry)
      if (isDirectory(candidate)) archDirs.push(candidate)
    }
  }
  return dedupe([...archDirs, ...baseDirs].filter(isDirectory))
}

function hostLibraryDirs(env: Env): string[] {
  return dedupe([...splitPathList(env.LD_LIBRARY_PATH), ...libraryDirsForRoot(path.sep)])
}

function vendorLibraryPath(file: string): string | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (typeof parsed !== 'object' || parsed === null) return null
    const icd = (parsed as { ICD?: unknown }).ICD
    if (typeof icd === 'string') return icd
    if (typeof icd !== 'object' || icd === null) return null
    const libraryPath = (icd as { library_path?: unknown }).library_path
    if (typeof libraryPath === 'string') return libraryPath
    if (Array.isArray(libraryPath) && typeof libraryPath[0] === 'string') return libraryPath[0]
    return null
  } catch {
    return null
  }
}

function vendorJsonUsable(file: string, libraryDirs: string[], root: string): boolean {
  const libraryPath = vendorLibraryPath(file)
  if (libraryPath === null) return false
  if (path.isAbsolute(libraryPath)) {
    const relative = libraryPath.replace(/^[/\\]+/, '')
    return isFile(libraryPath) || (root !== path.sep && isFile(path.join(root, relative)))
  }
  return libraryDirs.some((dir) => isFile(path.join(dir, libraryPath)))
}

function vendorJsonFilesIn(dir: string): string[] {
  return readDir(dir)
    .filter((entry) => entry.endsWith('.json'))
    .map((entry) => path.join(dir, entry))
    .filter(isFile)
}

function hostVendorDirs(env: Env): string[] {
  const dirs: string[] = []
  dirs.push(...splitPathList(env.__EGL_VENDOR_LIBRARY_DIRS))
  const xdgDataDirs = splitPathList(env.XDG_DATA_DIRS)
  const dataDirs = xdgDataDirs.length > 0 ? xdgDataDirs : ['/usr/local/share', '/usr/share']
  for (const base of dataDirs) {
    dirs.push(path.join(base, 'glvnd', 'egl_vendor.d'))
  }
  dirs.push('/etc/glvnd/egl_vendor.d', '/usr/share/glvnd/egl_vendor.d', '/usr/local/share/glvnd/egl_vendor.d')
  return dedupe(dirs.filter(isDirectory))
}

function discoverHostVendor(env: Env): string | null {
  const libraryDirs = hostLibraryDirs(env)
  const explicitFiles = splitPathList(env.__EGL_VENDOR_LIBRARY_FILENAMES)
  for (const file of explicitFiles) {
    if (isFile(file) && vendorJsonUsable(file, libraryDirs, path.sep)) return file
  }
  for (const dir of hostVendorDirs(env)) {
    for (const file of vendorJsonFilesIn(dir)) {
      if (vendorJsonUsable(file, libraryDirs, path.sep)) return file
    }
  }
  return null
}

/**
 * Roots that may hold an unpacked dependency tree in a restricted sandbox.
 * Each temp directory is checked both as a root itself and as a parent of a
 * `root/` folder, so the discovery does not depend on one fixed path.
 */
function candidateFallbackRoots(env: Env): string[] {
  const roots: string[] = []
  if (!isUnset(env, 'PLAYWRIGHT_DEPS_ROOT')) {
    roots.push(env.PLAYWRIGHT_DEPS_ROOT as string)
  }
  const tmpDir = os.tmpdir()
  for (const entry of readDir(tmpDir)) {
    const base = path.join(tmpDir, entry)
    if (!isDirectory(base)) continue
    roots.push(path.join(base, 'root'))
    roots.push(base)
  }
  return dedupe(roots.filter(isDirectory))
}

function discoverFallback(env: Env): {
  root: string
  vendorJson: string
  libraryDirs: string[]
} | null {
  for (const root of candidateFallbackRoots(env)) {
    const libraryDirs = libraryDirsForRoot(root)
    if (libraryDirs.length === 0) continue
    const vendorFiles: string[] = []
    for (const relative of [
      'usr/share/glvnd/egl_vendor.d',
      'etc/glvnd/egl_vendor.d',
      'usr/local/share/glvnd/egl_vendor.d',
    ]) {
      vendorFiles.push(...vendorJsonFilesIn(joinRoot(root, relative)))
    }
    for (const file of dedupe(vendorFiles)) {
      if (vendorJsonUsable(file, libraryDirs, root)) {
        return { root, vendorJson: file, libraryDirs }
      }
    }
  }
  return null
}

function hasAnyFile(target: string): boolean {
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(target, { withFileTypes: true })
  } catch {
    return false
  }
  for (const entry of entries) {
    if (entry.isFile()) return true
    if (entry.isDirectory() && hasAnyFile(path.join(target, entry.name))) return true
  }
  return false
}

function usableFontconfigFile(file: string): boolean {
  let xml: string
  try {
    xml = fs.readFileSync(file, 'utf8')
  } catch {
    return false
  }
  if (!/<fontconfig[\s>]/.test(xml)) return false
  const dirs = [...xml.matchAll(/<dir(?:\s[^>]*)?>([\s\S]*?)<\/dir>/g)]
    .map((match) => match[1]?.trim() ?? '')
    .filter((dir) => dir.length > 0)
  return dirs.some((dir) => isDirectory(dir) && hasAnyFile(dir))
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function fontDirsForRoot(root: string): string[] {
  const dirs: string[] = []
  for (const relative of ['usr/share/fonts', 'usr/local/share/fonts']) {
    const dir = joinRoot(root, relative)
    if (isDirectory(dir) && hasAnyFile(dir)) dirs.push(dir)
  }
  return dirs
}

function discoverFontConfig(roots: string[]): string | null {
  const tmpDir = os.tmpdir()
  const existingCandidates: string[] = []
  for (const entry of readDir(tmpDir)) {
    if (entry.endsWith('.conf')) existingCandidates.push(path.join(tmpDir, entry))
  }
  for (const root of roots) {
    existingCandidates.push(joinRoot(root, 'etc/fonts/fonts.conf'))
  }
  for (const file of dedupe(existingCandidates)) {
    if (isFile(file) && usableFontconfigFile(file)) return file
  }

  let fontDir: string | null = null
  for (const root of roots) {
    const dirs = fontDirsForRoot(root)
    if (dirs.length > 0) {
      fontDir = dirs[0] as string
      break
    }
  }
  if (fontDir === null) return null

  const cacheDir = path.join(tmpDir, 'playwright-fontconfig-cache')
  try {
    fs.mkdirSync(cacheDir, { recursive: true })
  } catch {
    // Fontconfig can still use its default cache directory.
  }
  const configFile = path.join(tmpDir, 'playwright-fonts.conf')
  const xml = [
    '<?xml version="1.0"?>',
    '<!DOCTYPE fontconfig SYSTEM "fonts.dtd">',
    '<fontconfig>',
    `  <dir>${escapeXml(fontDir)}</dir>`,
    `  <cachedir>${escapeXml(cacheDir)}</cachedir>`,
    '</fontconfig>',
    '',
  ].join('\n')
  try {
    fs.writeFileSync(configFile, xml)
    return configFile
  } catch {
    return null
  }
}

/**
 * Fill only missing Playwright browser environment variables.
 *
 * On a host with a usable EGL vendor JSON in the normal loader paths this is
 * a no-op. Otherwise it looks for a locally unpacked dependency root, then
 * fills only unset or empty variables. Caller-provided values are preserved.
 */
export function ensurePlaywrightEnv(env: Env = process.env): PlaywrightEnvSetup {
  const result: PlaywrightEnvSetup = {
    hostVendorJson: discoverHostVendor(env),
    fallbackRoot: null,
    vendorJson: null,
    libraryDirs: [],
    fontConfigFile: null,
    changed: [],
  }

  // The host can already find EGL. Leave every variable exactly as it is.
  if (result.hostVendorJson !== null) {
    return result
  }

  const roots = candidateFallbackRoots(env)
  const fallback = discoverFallback(env)
  if (fallback === null) {
    return result
  }

  result.fallbackRoot = fallback.root
  result.vendorJson = fallback.vendorJson
  result.libraryDirs = fallback.libraryDirs

  if (isUnset(env, 'LD_LIBRARY_PATH')) {
    env.LD_LIBRARY_PATH = fallback.libraryDirs.join(path.delimiter)
    result.changed.push('LD_LIBRARY_PATH')
  }

  if (isUnset(env, '__EGL_VENDOR_LIBRARY_FILENAMES')) {
    env.__EGL_VENDOR_LIBRARY_FILENAMES = fallback.vendorJson
    result.changed.push('__EGL_VENDOR_LIBRARY_FILENAMES')
  }

  if (isUnset(env, 'PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS')) {
    env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1'
    result.changed.push('PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS')
  }

  if (isUnset(env, 'FONTCONFIG_FILE')) {
    const fontConfigFile = discoverFontConfig([fallback.root, ...roots])
    if (fontConfigFile !== null) {
      env.FONTCONFIG_FILE = fontConfigFile
      result.fontConfigFile = fontConfigFile
      result.changed.push('FONTCONFIG_FILE')
    }
  }

  return result
}
