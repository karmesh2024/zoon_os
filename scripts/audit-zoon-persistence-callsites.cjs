#!/usr/bin/env node
/**
 * AST-backed persistence callsite inventory for Zoon.
 * Requires the repository's TypeScript devDependency; does not connect to a database.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');

const ROOT = process.cwd();
const OUTPUT = path.join(ROOT, 'reports', 'zoon-persistence-census.json');
const SKIP = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '.turbo']);
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs']);
const IMPORT_PATTERNS = [
  /@prisma\/client/,
  /(?:^|\/)prisma(?:\.ts|\.js)?$/,
  /(?:^|\/)db(?:\.ts|\.js)?$/,
  /supabase/,
  /postgres|pg$/,
  /drizzle|typeorm|sequelize|knex/
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}
function lineOf(source, node) {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}
function textOf(node) { return node.getText(); }
function addFinding(findings, source, file, node, kind, details) {
  findings.push({ file: path.relative(ROOT, file).replaceAll(path.sep, '/'), line: lineOf(source, node), kind, ...details });
}
function scriptKindFor(file) {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.tsx') return ts.ScriptKind.TSX;
  if (extension === '.ts' || extension === '.mts' || extension === '.cts') return ts.ScriptKind.TS;
  if (extension === '.jsx') return ts.ScriptKind.JSX;
  return ts.ScriptKind.JS;
}
function moduleName(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null;
}
function identifierRoot(node) {
  let cur = node;
  while (ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur) || ts.isCallExpression(cur)) {
    if (ts.isCallExpression(cur)) cur = cur.expression;
    else cur = cur.expression;
  }
  return ts.isIdentifier(cur) ? cur.text : null;
}
function collect(file, findings, errors) {
  let sourceText;
  try { sourceText = fs.readFileSync(file, 'utf8'); }
  catch (e) { errors.push({ file: path.relative(ROOT, file), error: String(e) }); return; }
  const source = ts.createSourceFile(
    file,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(file)
  );
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const mod = moduleName(node.moduleSpecifier);
      if (mod && IMPORT_PATTERNS.some(p => p.test(mod))) {
        const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
        const bindings = clause && clause.namedBindings;
        const imported = [
          ...(clause?.name ? [{ imported: 'default', local: clause.name.text }] : []),
          ...(bindings && ts.isNamedImports(bindings)
            ? bindings.elements.map(e => ({ imported: e.propertyName?.text || e.name.text, local: e.name.text }))
            : bindings && ts.isNamespaceImport(bindings) ? [{ imported: '*', local: bindings.name.text }] : [])
        ];
        addFinding(findings, source, file, node, ts.isImportDeclaration(node) ? 'module-import' : 'module-re-export', { module: mod, bindings: imported });
      }
    }
    if (ts.isCallExpression(node)) {
      const exp = node.expression;
      if ((ts.isIdentifier(exp) && exp.text === 'require') || exp.kind === ts.SyntaxKind.ImportKeyword) {
        const mod = moduleName(node.arguments[0]);
        if (mod && IMPORT_PATTERNS.some(p => p.test(mod))) {
          addFinding(findings, source, file, node, 'dynamic-or-commonjs-import', { module: mod });
        }
      }
      if (ts.isPropertyAccessExpression(exp)) {
        const root = identifierRoot(exp.expression);
        const member = exp.name.text;
        if (root === 'prisma' || root === 'db' || root === 'supabase' || root === 'supabaseAdmin') {
          addFinding(findings, source, file, node, 'persistence-call', { receiver: root, method: member, expression: textOf(node).slice(0, 240) });
        }
      }
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && /PrismaClient|Pool|Client/.test(node.expression.text)) {
      addFinding(findings, source, file, node, 'database-client-construction', { constructor: node.expression.text });
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'prisma') {
      // Capture non-call property references too, including transaction/raw methods.
      if (!ts.isCallExpression(node.parent) || node.parent.expression !== node) {
        addFinding(findings, source, file, node, 'prisma-property-reference', { property: node.name.text });
      }
    }
    if (ts.isAsExpression(node) && /\bany\b/.test(node.type.getText(source)) && /prisma|supabase|database|repository/i.test(node.expression.getText(source))) {
      addFinding(findings, source, file, node, 'persistence-any-cast', { expression: textOf(node).slice(0, 240) });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (source.parseDiagnostics.length) {
    for (const d of source.parseDiagnostics) errors.push({
      file: path.relative(ROOT, file).replaceAll(path.sep, '/'),
      line: d.file && d.start != null ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : null,
      error: ts.flattenDiagnosticMessageText(d.messageText, ' ')
    });
  }
}

const files = walk(ROOT);
const findings = [];
const errors = [];
for (const file of files) collect(file, findings, errors);
findings.sort((a,b) => a.file.localeCompare(b.file) || a.line-b.line || a.kind.localeCompare(b.kind));
const counts = findings.reduce((acc, f) => (acc[f.kind] = (acc[f.kind] || 0) + 1, acc), {});
const result = {
  generatedAt: new Date().toISOString(),
  scope: 'Working-tree source tree excluding generated/dependency directories; includes tracked and non-ignored untracked JS/TS family files.',
  parser: 'TypeScript compiler API',
  filesScanned: files.length,
  findingCount: findings.length,
  counts,
  parseOrReadErrors: errors,
  findings
};
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2) + '\n');
const digest = crypto.createHash('sha256').update(fs.readFileSync(OUTPUT)).digest('hex');
process.stdout.write(JSON.stringify({ output: path.relative(ROOT, OUTPUT), filesScanned: files.length, findingCount: findings.length, counts, parseOrReadErrors: errors.length, sha256: digest }, null, 2) + '\n');
if (errors.length) process.exitCode = 2;
