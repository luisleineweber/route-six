import { readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

it('keeps domain dependencies within src/domain', () => {
  const root = fileURLToPath(new URL('../src/domain/', import.meta.url));
  const violations: string[] = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.[cm]?tsx?$/.test(entry.name)) continue;
    const file = join(entry.parentPath, entry.name);
    const { importedFiles, referencedFiles, typeReferenceDirectives } = ts.preProcessFile(
      readFileSync(file, 'utf8'), true, true,
    );
    for (const { fileName } of [...importedFiles, ...referencedFiles]) {
      const target = relative(root, resolve(entry.parentPath, fileName));
      if (!fileName.startsWith('.') || target === '..' || target.startsWith(`..${sep}`) || isAbsolute(target)) {
        violations.push(`${relative(root, file)} imports ${fileName}. Move the dependency out of the domain caller.`);
      }
    }
    for (const { fileName } of typeReferenceDirectives) {
      violations.push(`${relative(root, file)} references ambient types from ${fileName}.`);
    }
  }
  expect(violations).toEqual([]);
});
