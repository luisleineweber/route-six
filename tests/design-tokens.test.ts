import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// DESIGN.md describes the system. This test keeps the stylesheets and icons on it.
const files = ['src/styles.css', ...readdirSync('src/styles').map(name => `src/styles/${name}`)];
const read = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('src/styles/tokens.css');
const styles = files.filter(file => !file.endsWith('/tokens.css')).map(file => ({ file, css: read(file) }));

type Declaration = { file: string; property: string; value: string };
const declarations: Declaration[] = styles.flatMap(({ file, css }) =>
  [...css.matchAll(/(?<=[{;]\s*)([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map(([, property, value]) => ({ file, property, value: value.trim() })));

/** Lists the declarations of some properties that a rule does not allow. */
const offenders = (property: RegExp, allowed: (value: string) => boolean) => declarations
  .filter(entry => property.test(entry.property) && !allowed(entry.value))
  .map(({ file, property: name, value }) => `${file}: ${name}: ${value}`);

const lengths = (value: string) => [...value.replace(/var\([^)]*\)/g, '').matchAll(/-?[\d.]+(?:rem|px)/g)].map(([length]) =>
  parseFloat(length) * (length.endsWith('rem') ? 16 : 1));

describe('design tokens', () => {
  it('has the seven steps of the space scale, each named by its size', () => {
    const steps = [...tokens.matchAll(/--space-(\d+): ([\d.]+)rem/g)].map(([, name, rem]) => [Number(name), Number(rem) * 16]);
    expect(steps).toEqual([4, 8, 12, 16, 24, 32, 48].map(size => [size, size]));
  });

  it('defines every custom property that a stylesheet reads', () => {
    const source = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(name => /\.tsx?$/.test(name))
      .map(name => readFileSync(`src/${name}`, 'utf8')).join('\n');
    const all = [tokens, ...styles.map(({ css }) => css)].join('\n');
    const read = new Set([...all.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name).filter(name => !name.startsWith('--radix-')));
    expect([...read].filter(name => !new RegExp(`${name}\\s*:`).test(all) && !source.includes(`'${name}'`))).toEqual([]);
  });

  it('has no token without a use', () => {
    const all = [tokens, ...styles.map(({ css }) => css)].join('\n');
    const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name));
    expect([...defined].filter(name => !all.includes(`var(${name}`))).toEqual([]);
  });
});

describe('stylesheets use the tokens', () => {
  it('takes padding, margins, and gaps from the space scale', () => {
    // A calc() may add the size of an icon beside the text. Only screen reader text has a raw margin.
    expect(offenders(/^(padding|margin|gap|row-gap|column-gap)/, value =>
      value === '-1px' || lengths(value.replace(/calc\(.*\)|m(?:in|ax)\(.*\)/g, '')).length === 0)).toEqual([]);
  });

  it('sets text with a text style, never with a separate size or weight', () => {
    expect(offenders(/^font$/, value => value === 'inherit' || /^var\(--type-[\w-]+\)$/.test(value))).toEqual([]);
    expect(offenders(/^font-(size|family)$/, () => false)).toEqual([]);
    expect(offenders(/^font-weight$/, value => value === '600')).toEqual([]);
  });

  it('takes corners from the radius tokens', () => {
    expect(offenders(/radius$/, value => value === '50%' || /12px/.test(value)
      || value.split(' ').every(part => part === '0' || /^var\(--radius-[\w-]+\)$/.test(part)))).toEqual([]);
  });

  it('takes shadows and rings from the elevation tokens', () => {
    expect(offenders(/^box-shadow$/, value => value === 'none' || /var\(--(elevation|ring)-/.test(value) || /^inset 0 0 0 [12]px var\(/.test(value))).toEqual([]);
  });

  it('takes the time of every state change from the motion tokens', () => {
    expect(offenders(/^transition/, value => value === 'none !important' || !/\d+m?s/.test(value.replace('0s linear 200ms', '').replace(/\b0s\b/, '')))).toEqual([]);
  });

  it('defines colours only in the tokens', () => {
    // The glow of a logo and the accent of the next game are not part of the theme.
    expect(offenders(/^(?!--next-accent)/, value => !/oklch\([\d.]|#[\da-f]{3,8}\b|rgb/i.test(value) || value.startsWith('drop-shadow'))).toEqual([]);
  });

  it('keeps sizes and offsets on the 4-pixel grid', () => {
    const grid = (value: string) => lengths(value).every(length => Math.abs(length) <= 2 || length % 4 === 0);
    expect(offenders(/^(min-|max-)?(width|height|inline-size|block-size)$|^inset/, grid)).toEqual([]);
  });
});

it('uses three icon sizes: 16 beside text, 20 alone, 24 as a symbol; type logos may also be 32', () => {
  const sizes = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.tsx'))
    .flatMap(name => [...readFileSync(`src/${name}`, 'utf8').matchAll(/<(\w+)[^<>]*? size=\{(\d+)\}/g)].map(([, tag, size]) => ({ name, tag, size: Number(size) })));
  expect(sizes.length).toBeGreaterThan(20);
  expect(sizes.filter(({ tag, size }) => !(tag === 'TypeIcon' ? [16, 20, 24, 32] : [16, 20, 24]).includes(size))).toEqual([]);
});
