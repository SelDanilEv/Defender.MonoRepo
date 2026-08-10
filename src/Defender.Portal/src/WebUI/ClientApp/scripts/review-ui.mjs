import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);
const ignoredDirectories = new Set(["build", "coverage", "dist", "node_modules"]);
const hexColorPattern = /#[0-9a-fA-F]{3,8}\b/g;
const customPropertyPattern = /["']?--[a-zA-Z0-9_-]+["']?\s*:\s*([^,}\n]+)/g;

function isColorCheckExcluded(relativePath) {
  const normalizedPath = relativePath.split(path.sep).join("/");
  return normalizedPath.startsWith("theme/") || /\.test\.[^/]+$/u.test(normalizedPath);
}

function lineNumber(source, index) {
  return source.slice(0, index).split("\n").length;
}

function createViolation(relativePath, source, index, rule, message) {
  return {
    file: relativePath.split(path.sep).join("/"),
    line: lineNumber(source, index),
    message,
    rule,
  };
}

async function getSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        files.push(...await getSourceFiles(entryPath));
      }
      continue;
    }

    if (entry.isFile() && sourceExtensions.has(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }

  return files;
}

function collectPatternViolations(violations, relativePath, source, pattern, rule, message) {
  for (const match of source.matchAll(pattern)) {
    violations.push(createViolation(relativePath, source, match.index, rule, message));
  }
}

function auditSource(relativePath, source) {
  const violations = [];

  collectPatternViolations(
    violations,
    relativePath,
    source,
    /import\s*{[^}]*\bStack\b[^}]*}\s*from\s*["']@mui\/material["']/g,
    "stack-import",
    "Stack import is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /import\s+[^;]+\s+from\s*["']@mui\/material\/Stack["']/g,
    "stack-import",
    "Stack import is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /display\s*:\s*["']flex["']/g,
    "layout-display",
    "display: 'flex' is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /display\s*:\s*["']grid["']/g,
    "layout-display",
    "display: 'grid' is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /flexShrink\s*:/g,
    "flex-shrink",
    "flexShrink is prohibited. Use Grid sizing and spacing props.",
  );

  const customPropertyLines = new Set();
  for (const match of source.matchAll(customPropertyPattern)) {
    customPropertyLines.add(lineNumber(source, match.index));
    if (!match[1].includes("theme.")) {
      violations.push(createViolation(
        relativePath,
        source,
        match.index,
        "css-custom-property",
        "CSS custom property values must originate from the typed MUI theme.",
      ));
    }
  }

  if (!isColorCheckExcluded(relativePath)) {
    for (const match of source.matchAll(hexColorPattern)) {
      if (customPropertyLines.has(lineNumber(source, match.index))) {
        continue;
      }

      violations.push(createViolation(
        relativePath,
        source,
        match.index,
        "feature-color",
        `Literal feature color ${match[0]} is prohibited. Use a typed MUI theme token.`,
      ));
    }
  }

  return violations;
}

export async function auditUi(sourceRoot) {
  const files = await getSourceFiles(sourceRoot);
  const violations = [];

  for (const filePath of files.sort()) {
    const source = await readFile(filePath, "utf8");
    violations.push(...auditSource(path.relative(sourceRoot, filePath), source));
  }

  return violations.sort((left, right) => (
    left.file.localeCompare(right.file)
    || left.line - right.line
    || left.rule.localeCompare(right.rule)
  ));
}

async function runCli() {
  const sourceRoot = path.resolve(process.cwd(), "src");
  const violations = await auditUi(sourceRoot);

  if (violations.length === 0) {
    console.log("UI_REVIEW PASS");
    return;
  }

  console.error(`UI_REVIEW FAIL violations=${violations.length}`);
  for (const violation of violations) {
    console.error(`${violation.file}:${violation.line} ${violation.message}`);
  }
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
