export const metadata = { title: 'وكيلي', robots: 'noindex' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ar" dir="rtl"><body style={{ fontFamily: 'system-ui', display: 'grid', placeItems: 'center', minHeight: '90vh' }}>{children}</body></html>
}
