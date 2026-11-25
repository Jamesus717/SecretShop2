import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { buildSponsors } from './sponsors';
import { Logo } from '../pages/Home/Sponsors';

const fri = (url: string | null) => buildSponsors(url).find((s) => s.name === 'FriGuys')!;

describe('FriGuys link', () => {
  it('has no href and renders no anchor when the URL is null', () => {
    expect(fri(null).href).toBeNull();
    expect(renderToStaticMarkup(createElement(Logo, { s: fri(null) }))).not.toContain('<a');
  });
  it('links out safely when the URL is set', () => {
    const html = renderToStaticMarkup(createElement(Logo, { s: fri('https://friguys.example/') }));
    expect(html).toContain('href="https://friguys.example/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
