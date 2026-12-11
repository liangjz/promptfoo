import path from 'node:path';
import type { PathLike } from 'node:fs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock fs before importing the module - spread original to keep other functions working
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    default: {
      ...actual,
      existsSync: vi.fn(),
    },
  };
});

vi.mock('../../src/esm', () => ({
  getDirectory: vi.fn(),
}));

vi.mock('../../src/logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

import fs from 'node:fs';

import { getDirectory } from '../../src/esm';
import logger from '../../src/logger';
import { findStaticDir } from '../../src/server/server';

describe('findStaticDir', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns standard path when index.html exists there (development)', () => {
    // Simulate development: getDirectory returns 'src/', app is at 'src/app/'
    vi.mocked(getDirectory).mockReturnValue('/project/src');
    vi.mocked(fs.existsSync).mockImplementation((filePath: PathLike) => {
      // Standard path check: /project/src/app/index.html
      return String(filePath) === path.join('/project/src', 'app', 'index.html');
    });

    const result = findStaticDir();

    expect(result).toBe(path.join('/project/src', 'app'));
    expect(logger.debug).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('returns parent path when bundled (standard path missing, parent exists)', () => {
    // Simulate bundled: getDirectory returns 'dist/src/server/', app is at 'dist/src/app/'
    vi.mocked(getDirectory).mockReturnValue('/project/dist/src/server');
    vi.mocked(fs.existsSync).mockImplementation((filePath: PathLike) => {
      const pathStr = String(filePath);
      // Standard path doesn't exist
      if (pathStr === path.join('/project/dist/src/server', 'app', 'index.html')) {
        return false;
      }
      // Parent path exists: /project/dist/src/app/index.html
      if (pathStr === path.resolve('/project/dist/src/server', '..', 'app', 'index.html')) {
        return true;
      }
      return false;
    });

    const result = findStaticDir();

    expect(result).toBe(path.resolve('/project/dist/src/server', '..', 'app'));
    expect(logger.debug).toHaveBeenCalledWith(
      expect.stringContaining('Static directory resolved to parent'),
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('falls back to standard path with warning when neither path exists', () => {
    vi.mocked(getDirectory).mockReturnValue('/project/dist/src/server');
    vi.mocked(fs.existsSync).mockReturnValue(false);

    const result = findStaticDir();

    // Should return standard path as fallback
    expect(result).toBe(path.join('/project/dist/src/server', 'app'));
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Static directory not found'));
  });

  it('checks index.html in both paths before falling back', () => {
    vi.mocked(getDirectory).mockReturnValue('/test/dir');
    vi.mocked(fs.existsSync).mockReturnValue(false);

    findStaticDir();

    // Should have checked both paths
    expect(fs.existsSync).toHaveBeenCalledWith(path.join('/test/dir', 'app', 'index.html'));
    expect(fs.existsSync).toHaveBeenCalledWith(
      path.resolve('/test/dir', '..', 'app', 'index.html'),
    );
  });

  it('prefers built app over source app when running from source and a build exists', () => {
    // dev/tsx: getDirectory returns 'src', source app at 'src/app', built copy at 'dist/src/app'
    vi.mocked(getDirectory).mockReturnValue('/project/src');
    const builtApp = path.resolve('/project/src', '..', 'dist', 'src', 'app');
    vi.mocked(fs.existsSync).mockImplementation((filePath: PathLike) => {
      const pathStr = String(filePath);
      // Source app index and built app index both exist
      return (
        pathStr === path.join('/project/src', 'app', 'index.html') ||
        pathStr === path.join(builtApp, 'index.html')
      );
    });

    const result = findStaticDir();

    // Should prefer the built app over the unbuilt source dir
    expect(result).toBe(builtApp);
    expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining('preferring built app'));
  });

  it('serves source app when running from source but no build exists', () => {
    // dev/tsx without a prior build: only the source app dir has an index.html
    vi.mocked(getDirectory).mockReturnValue('/project/src');
    vi.mocked(fs.existsSync).mockImplementation((filePath: PathLike) => {
      return String(filePath) === path.join('/project/src', 'app', 'index.html');
    });

    const result = findStaticDir();

    expect(result).toBe(path.join('/project/src', 'app'));
  });
});
