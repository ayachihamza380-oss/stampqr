'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
export function Refresh() {
  const r = useRouter();
  useEffect(() => { const t = setInterval(() => r.refresh(), 4000); return () => clearInterval(t); }, [r]);
  return null;
}
export function Submit({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return <button {...p} disabled={pending}>{pending ? '…' : children}</button>;
}
export const Print = () => <button onClick={() => print()}>طباعة QR</button>;
