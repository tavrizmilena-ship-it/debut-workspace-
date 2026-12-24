import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/manrope';
import './globals.css';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: 'DÉBUT Workspace',
  description: 'Одно пространство. Одна команда. Всё в движении.',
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
