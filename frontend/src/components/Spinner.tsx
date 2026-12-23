import { LoaderCircle } from 'lucide-react';
import clsx from 'clsx';

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={clsx('animate-spin', className)} aria-hidden />;
}
