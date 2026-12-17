import { useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Sidebar } from './components/layout/Sidebar';
import { MainPanel } from './components/layout/MainPanel';
import { StatusBar } from './components/layout/StatusBar';
import { useFolderStore } from './stores/folderStore';
import { useUIStore } from './stores/uiStore';
import { useSearchStore } from './stores/searchStore';
import { useOcrStore } from './stores/ocrStore';
import { useStartup } from './hooks/useStartup';
import { useAppUpdates } from './hooks/useAppUpdates';
import type { IndexProgress, PaddleInstallProgress, RapidInstallProgress, SearchProgress, WindowsOcrProgress } from './types';

export default function App() {
  const startup = useStartup();
  useAppUpdates(startup.ready);
  const loadFolders = useFolderStore((s) => s.loadFolders);
  const setIndexProgress = useFolderStore((s) => s.setIndexProgress);
  const updateSearchProgress = useSearchStore((s) => s.updateProgress);
  const updateWindowsOcrProgress = useOcrStore((s) => s.updateWindowsProgress);
  const updatePaddleInstallProgress = useOcrStore((s) => s.updatePaddleInstallProgress);
  const updateRapidInstallProgress = useOcrStore((s) => s.updateRapidInstallProgress);
  const queueFolderOcr = useOcrStore((s) => s.queueFolderOcr);
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const theme = useUIStore((s) => s.theme);
  const language = useUIStore((s) => s.language);

  useEffect(() => {
    if (startup.ready) void loadFolders();
  }, [loadFolders, startup.ready]);

  useEffect(() => {
    // Listen for indexing progress events from Rust backend
    const unlisten = listen<IndexProgress>('indexing:progress', (event) => {
      setIndexProgress(event.payload);
      if (
        event.payload.status === 'completed' &&
        event.payload.ocr_after_index &&
        event.payload.folder_id !== null
      ) {
        void queueFolderOcr(event.payload.folder_id).catch((error) => {
          console.error('Failed to queue OCR after indexing:', error);
        });
      }
    });
    const unlistenSearch = listen<SearchProgress>('search:progress', (event) => {
      updateSearchProgress(event.payload);
    });
    const unlistenOcr = listen<WindowsOcrProgress>('ocr:progress', (event) => {
      updateWindowsOcrProgress(event.payload);
    });
    const unlistenPaddleInstall = listen<PaddleInstallProgress>('paddle-install:progress', (event) => {
      updatePaddleInstallProgress(event.payload);
    });
    const unlistenRapidInstall = listen<RapidInstallProgress>('rapid-install:progress', (event) => {
      updateRapidInstallProgress(event.payload);
    });

    return () => {
      unlisten.then((fn) => fn());
      unlistenSearch.then((fn) => fn());
      unlistenOcr.then((fn) => fn());
      unlistenPaddleInstall.then((fn) => fn());
      unlistenRapidInstall.then((fn) => fn());
    };
  }, [queueFolderOcr, setIndexProgress, updatePaddleInstallProgress, updateRapidInstallProgress, updateSearchProgress, updateWindowsOcrProgress]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f0f0f' : '#fafafa');
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    // Keep the application context menu consistent. File surfaces provide their
    // own Save As action when the user right-clicks a document.
    const suppressNativeContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };
    window.addEventListener('contextmenu', suppressNativeContextMenu);
    return () => window.removeEventListener('contextmenu', suppressNativeContextMenu);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'zh-CN' ? 'XDocuments 文档管理器' : 'XDocuments Manager';
  }, [language]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface-50 dark:bg-surface-950">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[100] -translate-y-20 rounded-md bg-white px-3 py-2 text-sm font-medium text-surface-900 shadow-lg transition-transform focus:translate-y-0 dark:bg-surface-800 dark:text-surface-100"
      >
        {language === 'zh-CN' ? '跳转到主要内容' : 'Skip to main content'}
      </a>
      <h1 className="sr-only">XDocuments Manager</h1>
      {sidebarOpen && <Sidebar />}
      <div className="flex flex-col flex-1 min-w-0">
        <MainPanel startup={startup} />
        <StatusBar startup={startup} />
      </div>
    </div>
  );
}
