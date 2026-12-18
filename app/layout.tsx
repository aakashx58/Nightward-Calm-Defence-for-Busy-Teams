import type {Metadata} from 'next';
import {Inter} from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Nightward — Calm Defence for Busy Teams',
  description:
    "Nightward helps modern teams stay ahead of threats with intelligent monitoring, rapid response and security built for what's next.",
  openGraph: {
    title: 'Nightward — Calm Defence for Busy Teams',
    description:
      "Nightward helps modern teams stay ahead of threats with intelligent monitoring, rapid response and security built for what's next.",
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Nightward — Calm Defence for Busy Teams',
    description:
      "Nightward helps modern teams stay ahead of threats with intelligent monitoring, rapid response and security built for what's next.",
  },
};

const unitBootScript = `
(function(){
  try {
    var w = document.documentElement.clientWidth || window.innerWidth;
    var u = w <= 820 ? Math.min(w / 390, 1.5) : w / 1440;
    document.documentElement.style.setProperty('--u', u + 'px');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.classList.add('anim');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: unitBootScript}} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
