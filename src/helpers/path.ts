import path from 'node:path';

export function toPosixPath(filePath: string): string {
  return filePath.split(path.sep).join(path.posix.sep);
}

export function toLocalPath(filePath: string): string {
  return filePath.split(path.posix.sep).join(path.sep);
}

// True when filePath is below directory. False for directory itself, for
// paths above it and for paths on another drive.
export function isInsideDirectory(
  filePath: string,
  directory: string
): boolean {
  const relativePath = path.relative(directory, filePath);
  return (
    relativePath !== '' &&
    relativePath !== '..' &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath)
  );
}
