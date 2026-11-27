import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'CampusFest Growth Center', description: 'Attendee growth analytics, planning and AI copilot for CampusFest' };
export default function Root({ children }: { children: React.ReactNode }) { return (<html lang="en"><body>{children}</body></html>); }
