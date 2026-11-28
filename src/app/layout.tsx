import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import NextAuthProvider from '@/components/providers/NextAuthProvider';

export const metadata: Metadata = {
  title: 'DevPractice — Real-World Engineering Practice & Assessment',
  description:
    'Debug multi-file repositories, implement features, and train with policy-controlled AI in an isolated browser IDE.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('devpractice-theme');
                  var root = document.documentElement;
                  if (theme === 'dark') {
                    root.classList.add('dark');
                    root.classList.remove('light');
                    root.setAttribute('data-theme', 'dark');
                    root.style.colorScheme = 'dark';
                  } else {
                    root.classList.remove('dark');
                    root.classList.add('light');
                    root.setAttribute('data-theme', 'light');
                    root.style.colorScheme = 'light';
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="bg-[#FAF9F7] text-slate-900 dark:bg-[#0C0D12] dark:text-slate-100 min-h-screen flex flex-col font-sans antialiased selection:bg-[#5B46F6]/20 selection:text-slate-900 dark:selection:text-white transition-colors duration-200 relative">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#5B46F6] focus:text-white focus:text-xs focus:font-semibold"
        >
          Skip to main content
        </a>
        <NextAuthProvider>
          <AuthProvider>
            <ThemeProvider>
              <Navbar />
              <main id="main-content" className="flex-1 relative z-10">
                {children}
              </main>
              <Footer />
            </ThemeProvider>
          </AuthProvider>
        </NextAuthProvider>
      </body>
    </html>
  );
}
