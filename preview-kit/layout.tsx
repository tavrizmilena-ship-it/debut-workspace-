import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/manrope';
import './globals.css';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: 'DÉBUT Workspace — превью',
  description: 'Одно пространство. Одна команда. Всё в движении.',
  other: {
    'claude:search': 'Кликабельное превью DÉBUT Workspace — внутреннего таск-менеджера небольшой творческой команды — на примерных данных. Можно переключаться между видом админа и участника, смотреть главную, мои задачи, общие задачи, которые можно взять себе, все задачи таблицей, доской или списком и цветные страницы проектов. Похоже на Linear или Asana, в тёмно-синих, бирюзовых и жёлтых тонах.',
  },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#203D57' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-dvh">
        {children}
        <Toaster position="bottom-right" toastOptions={{ className: 'font-sans' }} />
      </body>
    </html>
  );
}
