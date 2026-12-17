import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Save } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { savePdfAs } from '../lib/tauri';

export function usePdfSave(previewPath?: string) {
  const { t } = useI18n();
  const [menu, setMenu] = useState<{ path: string; x: number; y: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const save = useCallback(async (path: string) => {
    setMenu(null);
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await savePdfAs(path);
    } catch (reason) {
      setError(String(reason));
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!menu) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-file-context-menu]')) return;
      setMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
  }, [menu]);

  useEffect(() => {
    if (!previewPath && !menu) return;
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && menu) {
        event.stopPropagation();
        setMenu(null);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        // A right-clicked row can differ from the PDF in the preview pane.
        if (!menu && document.querySelector('[data-file-context-menu]')) return;
        const path = menu?.path ?? previewPath;
        if (path && !event.repeat) void save(path);
      }
    }
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [menu, previewPath, save]);

  function contextMenu(event: MouseEvent, path: string) {
    event.preventDefault();
    setMenu({ path, x: event.clientX, y: event.clientY });
  }

  const controls = <>
    {menu && createPortal(
      <button type="button" data-file-context-menu autoFocus
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => void save(menu.path)}
        style={{ left: Math.max(0, Math.min(menu.x, window.innerWidth - 192)), top: Math.max(0, Math.min(menu.y, window.innerHeight - 48)) }}
        className="fixed z-[100] flex h-10 w-48 items-center gap-2 rounded-lg border border-surface-200 bg-white px-3 text-sm text-surface-900 shadow-lg hover:bg-surface-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:hover:bg-surface-700">
        <Save size={15} />{t('files.saveAs')}
      </button>, document.body)}
    {error && <div role="alert" className="flex shrink-0 items-center justify-between gap-2 break-all bg-red-50 px-4 py-2 text-xs text-red-700">
      <span>{t('files.saveFailed', { error })}</span>
      <button type="button" onClick={() => setError(null)} aria-label={t('common.close')}>×</button>
    </div>}
  </>;
  return { save, contextMenu, controls };
}
