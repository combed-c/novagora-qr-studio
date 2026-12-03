import { memo } from 'react';
import { brand } from '../config/brand';
import { StampGlyph } from './Icons';
import './site.css';

export const Header = memo(function Header() {
  return (
    <header className="site-header">
      <span className="wordmark">
        <StampGlyph size={16} className="wordmark__glyph" />
        <span className="wordmark__name">{brand.productName}</span>
      </span>
      <a className="site-header__link" href={brand.authorUrl} target="_blank" rel="noopener">
        {brand.authorPrefix} {brand.name} <span aria-hidden="true">↗</span>
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </a>
    </header>
  );
});
