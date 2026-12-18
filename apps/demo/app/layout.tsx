import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';

export const metadata: Metadata = {
  title: 'IQaptcha — Prove you’re human. Show how sharp you are.',
  description:
    'Open-source, self-hostable cognitive verification. A reCAPTCHA-style widget that measures fluid reasoning with 5–7 adaptive puzzles, a 2PL IRT model and a signed token your backend can verify. Gate any page by minimum IQ.',
  applicationName: 'IQaptcha',
  authors: [{ name: 'Hazem Ali', url: 'https://github.com/DrHazemAli' }],
  creator: 'Hazem Ali',
  keywords: ['IQaptcha', 'CAPTCHA', 'cognitive verification', 'adaptive testing', 'IRT', 'fluid reasoning', 'open source'],
};

export const viewport: Viewport = {
  themeColor: '#F3EDE1',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="page-bg min-h-screen antialiased">{children}</body>
    </html>
  );
}
