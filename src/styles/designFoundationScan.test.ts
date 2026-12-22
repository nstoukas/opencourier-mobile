import fs from 'fs';
import path from 'path';
import ts from 'typescript';

// Reads src/styles/colors.ts and returns every key on `Colors` that aliases `color.input`
// (for example `gray4`, `gray7`, `gray9`, `gray12`).
function findColorsInputAliases(colorsFilePath: string): string[] {
  const source = fs.readFileSync(colorsFilePath, 'utf-8');
  const sourceFile = ts.createSourceFile(
    colorsFilePath,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const aliases: string[] = [];

  const isColorInputExpr = (node: ts.Expression): boolean => {
    if (ts.isPropertyAccessExpression(node)) {
      return (
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'color' &&
        node.name.text === 'input'
      );
    }
    if (ts.isElementAccessExpression(node)) {
      return (
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'color' &&
        ts.isStringLiteral(node.argumentExpression) &&
        node.argumentExpression.text === 'input'
      );
    }
    return false;
  };

  const visit = (node: ts.Node) => {
    if (
      ts.isPropertyAssignment(node) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
      isColorInputExpr(node.initializer)
    ) {
      aliases.push(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return aliases.sort();
}

// Walks a TypeScript/TSX file's AST and reports any `color` or `placeholderTextColor` property
// whose expression references `color.input`, `colors.light.input`, `colors.dark.input`, or any
// `Colors.<alias>` pointing at `color.input`.
function findInputAsTextColorViolations(
  filePath: string,
  source: string,
  inputAliases: readonly string[],
): string[] {
  const aliasSet = new Set(inputAliases);
  const scriptKind = filePath.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const violations: string[] = [];

  // Returns true if an expression references `color.input`, `colors.(light|dark).input`, or `Colors.<alias>`.
  const referencesInputColor = (node: ts.Node): boolean => {
    if (ts.isPropertyAccessExpression(node)) {
      const exprText = node.expression.getText(sourceFile);
      const propName = node.name.text;
      if (
        propName === 'input' &&
        (exprText === 'color' ||
          exprText === 'colors.light' ||
          exprText === 'colors.dark')
      ) {
        return true;
      }
      if (exprText === 'Colors' && aliasSet.has(propName)) {
        return true;
      }
    }
    if (ts.isElementAccessExpression(node)) {
      const exprText = node.expression.getText(sourceFile);
      if (ts.isStringLiteral(node.argumentExpression)) {
        const key = node.argumentExpression.text;
        if (
          key === 'input' &&
          (exprText === 'color' ||
            exprText === 'colors.light' ||
            exprText === 'colors.dark')
        ) {
          return true;
        }
        if (exprText === 'Colors' && aliasSet.has(key)) {
          return true;
        }
      }
    }
    let found = false;
    ts.forEachChild(node, child => {
      if (!found && referencesInputColor(child)) {
        found = true;
      }
    });
    return found;
  };

  const visit = (node: ts.Node) => {
    if (
      ts.isPropertyAssignment(node) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
      (node.name.text === 'color' || node.name.text === 'placeholderTextColor')
    ) {
      if (referencesInputColor(node.initializer)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        violations.push(
          `${filePath}:${line + 1}: ${node
            .getText(sourceFile)
            .replace(/\s+/g, ' ')}`,
        );
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return violations;
}

describe('AC-2, AC-3, AC-4: design foundation source scan', () => {
  const srcRoot = path.resolve(__dirname, '..');

  function getSourceFiles(dir: string): string[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...getSourceFiles(fullPath));
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.test.ts') &&
        !entry.name.endsWith('.test.tsx')
      ) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const allSourceFiles = getSourceFiles(srcRoot);

  it('contains no hex, rgb or rgba literals outside theme.ts and colors.ts', () => {
    // Exclude theme.ts and colors.ts (and any test files, already excluded by file finder)
    const filesToScan = allSourceFiles.filter(file => {
      const relative = path.relative(srcRoot, file);
      return relative !== 'styles/theme.ts' && relative !== 'styles/colors.ts';
    });

    const hexOrRgbRegex =
      /'#[0-9a-fA-F]{3,8}'|"#[0-9a-fA-F]{3,8}"|`#[0-9a-fA-F]{3,8}`|\brgba?\s*\(/;
    const violations: string[] = [];

    for (const file of filesToScan) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');

      lines.forEach((line, index) => {
        if (hexOrRgbRegex.test(line)) {
          const relative = path.relative(srcRoot, file);
          violations.push(
            `src/${relative}:${
              index + 1
            }: ${line.trim()} [Color literal found]`,
          );
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('contains no numeric fontSize or corner borderRadius outside theme.ts (shadowRadius allowed)', () => {
    // Exclude theme.ts (and any test files)
    const filesToScan = allSourceFiles.filter(file => {
      const relative = path.relative(srcRoot, file);
      return relative !== 'styles/theme.ts';
    });

    const numericRadiusOrFontSizeRegex =
      /\b(fontSize|borderRadius|borderTopLeftRadius|borderTopRightRadius|borderBottomLeftRadius|borderBottomRightRadius)\s*:\s*\d+/;
    const violations: string[] = [];

    for (const file of filesToScan) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');

      lines.forEach((line, index) => {
        if (numericRadiusOrFontSizeRegex.test(line)) {
          const relative = path.relative(srcRoot, file);
          violations.push(
            `src/${relative}:${
              index + 1
            }: ${line.trim()} [Numeric size/radius found]`,
          );
        }
      });
    }

    expect(violations).toEqual([]);
  });

  // Spec 0082 (row 306): `input` is for control edges only, never text.
  describe('input token is never a text colour (spec 0082, row 306)', () => {
    const colorsPath = path.resolve(__dirname, 'colors.ts');
    const inputAliases = findColorsInputAliases(colorsPath);

    it('finds the Colors aliases pointing at color.input', () => {
      // Sanity check so the scan cannot silently pass with an empty alias list.
      expect(inputAliases).toEqual(['gray12', 'gray4', 'gray7', 'gray9']);
    });

    it('has no style in src/ whose color (or placeholderTextColor) uses color.input or a Colors alias of it', () => {
      const filesToScan = allSourceFiles.filter(file => {
        const relative = path.relative(srcRoot, file);
        return (
          relative !== 'styles/theme.ts' && relative !== 'styles/colors.ts'
        );
      });

      const violations: string[] = [];
      for (const file of filesToScan) {
        const relative = `src/${path.relative(srcRoot, file)}`;
        const source = fs.readFileSync(file, 'utf-8');
        violations.push(
          ...findInputAsTextColorViolations(relative, source, inputAliases),
        );
      }

      expect(violations).toEqual([]);
    });

    it('flags direct, bracketed, alias, and conditional input text colours while ignoring borderColor and comments', () => {
      const sample = `
        const styles = {
          badDirect: { color: color.input },
          badBracket: { color: color['input'] },
          badAlias: { color: Colors.gray12 },
          badConditional: { color: disabled ? Colors.gray4 : color.foreground },
          badPlaceholder: { placeholderTextColor: color.input },
          okBorder: { borderColor: color.input },
          okBorderAlias: { borderColor: Colors.gray4 },
          okBackground: { backgroundColor: Colors.gray12 },
          // color: color.input
        };
      `;

      const found = findInputAsTextColorViolations(
        'sample.ts',
        sample,
        inputAliases,
      );
      expect(found).toHaveLength(5);
      expect(found.join('\n')).toContain('color: color.input');
      expect(found.join('\n')).toContain("color: color['input']");
      expect(found.join('\n')).toContain('color: Colors.gray12');
      expect(found.join('\n')).toContain(
        'color: disabled ? Colors.gray4 : color.foreground',
      );
      expect(found.join('\n')).toContain('placeholderTextColor: color.input');
    });
  });
});
