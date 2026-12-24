'use client';
import { navigate } from './navigation';
export default function Link({ href, children, onClick, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a href="#" {...rest} onClick={(e) => { e.preventDefault(); onClick?.(e); navigate(href); }}>{children}</a>
  );
}
