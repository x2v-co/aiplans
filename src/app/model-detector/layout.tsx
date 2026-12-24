import type { Metadata } from 'next';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Model Fingerprint & Capability Detector (Zero-Relay) | aiplans',
  description:
    'Isolated zero-relay workbench for deterministic CSP-7 capability verification and local/manual model response inspection. No analytics, no server proxy, API keys never touch aiplans servers.',
  robots: { index: true, follow: true },
};

/**
 * Dedicated isolated root document for /model-detector.
 * Deliberately does NOT mount GoogleAnalytics, ConsentManager, or any third-party script
 * so client-side navigation from the main site cannot leave window.gtag resident.
 */
export default function ModelDetectorIsolatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50 font-sans text-zinc-950 antialiased dark:bg-zinc-950 dark:text-zinc-50">
        {children}
      </body>
    </html>
  );
}
