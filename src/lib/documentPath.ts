export function joinDocumentPath(base: string, relative: string): string {
  const separator = base.startsWith('/') ? '/' : '\\';
  return `${base.replace(/[\\/]$/, '')}${separator}${relative.replace(/^[\\/]/, '')}`;
}
