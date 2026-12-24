'use client';
import dynamic from 'next/dynamic';
// The preview runs entirely in the browser (in-memory data), so it is never rendered on the server.
const Preview = dynamic(() => import('@/demo/preview'), {
  ssr: false,
  loading: () => <p style={{ padding: 24, fontFamily: 'system-ui', color: '#6B7280' }}>Loading the DÉBUT Workspace preview…</p>,
});
export default function Page() { return <Preview />; }
