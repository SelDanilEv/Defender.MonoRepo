import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);
const ignoredDirectories = new Set(["build", "coverage", "dist", "node_modules"]);
const hexColorPattern = /#[0-9a-fA-F]{3,8}\b/g;
const colorFunctionPattern = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\s*\(/g;
const customPropertyPattern = /["']?--[a-zA-Z0-9_-]+["']?\s*:\s*([^,}\n]+)/g;
const visualColorPropertyPattern = "(?:background(?:Color)?|border(?:Color|(?:Top|Right|Bottom|Left|Block(?:Start|End)?|Inline(?:Start|End)?)(?:Color)?)?|outline(?:Color)?|color|fill|stroke|boxShadow|textShadow|caretColor|columnRuleColor|textDecorationColor|textEmphasisColor|webkitTextFillColor|webkitTextStrokeColor)";
const namedColorPattern = new RegExp(`(?:["']?${visualColorPropertyPattern}["']?)\\s*:\\s*["']([^"']+)["']`, "g");
const directThemeExpressionPattern = /^theme(?:\.[a-zA-Z_$][\w$]*|\[["'][^"'\]]+["']\])+$/u;
const namedColors = new Set([
  "aliceblue", "antiquewhite", "aqua", "aquamarine", "azure", "beige", "bisque", "black", "blanchedalmond", "blue", "blueviolet", "brown", "burlywood", "cadetblue", "chartreuse", "chocolate", "coral", "cornflowerblue", "cornsilk", "crimson", "cyan", "darkblue", "darkcyan", "darkgoldenrod", "darkgray", "darkgreen", "darkgrey", "darkkhaki", "darkmagenta", "darkolivegreen", "darkorange", "darkorchid", "darkred", "darksalmon", "darkseagreen", "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise", "darkviolet", "deeppink", "deepskyblue", "dimgray", "dimgrey", "dodgerblue", "firebrick", "floralwhite", "forestgreen", "fuchsia", "gainsboro", "ghostwhite", "gold", "goldenrod", "gray", "green", "greenyellow", "grey", "honeydew", "hotpink", "indianred", "indigo", "ivory", "khaki", "lavender", "lavenderblush", "lawngreen", "lemonchiffon", "lightblue", "lightcoral", "lightcyan", "lightgoldenrodyellow", "lightgray", "lightgreen", "lightgrey", "lightpink", "lightsalmon", "lightseagreen", "lightskyblue", "lightslategray", "lightslategrey", "lightsteelblue", "lightyellow", "lime", "limegreen", "linen", "magenta", "maroon", "mediumaquamarine", "mediumblue", "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue", "mediumspringgreen", "mediumturquoise", "mediumvioletred", "midnightblue", "mintcream", "mistyrose", "moccasin", "navajowhite", "navy", "oldlace", "olive", "olivedrab", "orange", "orangered", "orchid", "palegoldenrod", "palegreen", "paleturquoise", "palevioletred", "papayawhip", "peachpuff", "peru", "pink", "plum", "powderblue", "purple", "rebeccapurple", "red", "rosybrown", "royalblue", "saddlebrown", "salmon", "sandybrown", "seagreen", "seashell", "sienna", "silver", "skyblue", "slateblue", "slategray", "slategrey", "snow", "springgreen", "steelblue", "tan", "teal", "thistle", "tomato", "transparent", "turquoise", "violet", "wheat", "white", "whitesmoke", "yellow", "yellowgreen",
]);

function isColorCheckExcluded(relativePath) {
  const normalizedPath = relativePath.split(path.sep).join("/");
  return normalizedPath.startsWith("theme/") || /\.test\.[^/]+$/u.test(normalizedPath);
}

function lineNumber(source, index) {
  return source.slice(0, index).split("\n").length;
}

function lineFingerprint(source, index) {
  const lineStart = source.lastIndexOf("\n", index - 1) + 1;
  const lineEnd = source.indexOf("\n", index);
  const line = source.slice(lineStart, lineEnd < 0 ? source.length : lineEnd).trim();
  return createHash("sha256").update(line).digest("hex");
}

function createViolation(relativePath, source, index, rule, message) {
  return {
    file: relativePath.split(path.sep).join("/"),
    fingerprint: lineFingerprint(source, index),
    line: lineNumber(source, index),
    message,
    rule,
  };
}

function violationKey(violation) {
  return `${violation.file}\0${violation.rule}\0${violation.fingerprint}`;
}

export function getUnbaselinedViolations(violations, baseline) {
  const remainingCounts = new Map();

  for (const entry of baseline) {
    const key = violationKey(entry);
    remainingCounts.set(key, (remainingCounts.get(key) ?? 0) + entry.count);
  }

  const unbaselinedViolations = [];

  for (const violation of violations) {
    const key = violationKey(violation);
    const remainingCount = remainingCounts.get(key) ?? 0;

    if (remainingCount === 0) {
      unbaselinedViolations.push(violation);
      continue;
    }

    remainingCounts.set(key, remainingCount - 1);
  }

  return unbaselinedViolations;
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

function collectMuiNamespaceStackViolations(violations, relativePath, source) {
  const sourceFile = ts.createSourceFile(relativePath, source, ts.ScriptTarget.Latest, true);
  const namespaceAliases = new Set();

  function collectNamespaceImports(node) {
    if (
      ts.isImportDeclaration(node)
      && ts.isStringLiteral(node.moduleSpecifier)
      && node.moduleSpecifier.text === "@mui/material"
      && node.importClause?.namedBindings
      && ts.isNamespaceImport(node.importClause.namedBindings)
    ) {
      namespaceAliases.add(node.importClause.namedBindings.name.text);
    }

    ts.forEachChild(node, collectNamespaceImports);
  }

  function collectStackAccesses(node) {
    if (
      ts.isPropertyAccessExpression(node)
      && ts.isIdentifier(node.expression)
      && namespaceAliases.has(node.expression.text)
      && node.name.text === "Stack"
    ) {
      violations.push(createViolation(
        relativePath,
        source,
        node.getStart(sourceFile),
        "stack-import",
        "Stack import is prohibited. Use Grid for layout.",
      ));
    }

    ts.forEachChild(node, collectStackAccesses);
  }

  collectNamespaceImports(sourceFile);
  if (namespaceAliases.size > 0) {
    collectStackAccesses(sourceFile);
  }
}

function collectJsxOpeningTags(source) {
  const tags = [];

  for (let index = 0; index < source.length; index += 1) {
    if (source[index] !== "<" || !/[A-Z]/u.test(source[index + 1] ?? "")) {
      continue;
    }

    let braceDepth = 0;
    let quote;
    let escaped = false;

    for (let cursor = index + 1; cursor < source.length; cursor += 1) {
      const character = source[cursor];

      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === quote) {
          quote = undefined;
        }
        continue;
      }

      if (character === '"' || character === "'" || character === "`") {
        quote = character;
      } else if (character === "{") {
        braceDepth += 1;
      } else if (character === "}" && braceDepth > 0) {
        braceDepth -= 1;
      } else if (character === ">" && braceDepth === 0) {
        tags.push({ index, source: source.slice(index, cursor + 1) });
        index = cursor;
        break;
      }
    }
  }

  return tags;
}

function collectJsxAttributeViolations(violations, relativePath, source, attributeNamePattern, rule, message) {
  const attributePattern = new RegExp(`(?<![-\\w])(?:${attributeNamePattern})(?![-\\w])(?=\\s*(?:=|/?>))`, "g");

  for (const tagMatch of collectJsxOpeningTags(source)) {
    for (const attributeMatch of tagMatch.source.matchAll(attributePattern)) {
      violations.push(createViolation(
        relativePath,
        source,
        tagMatch.index + attributeMatch.index,
        rule,
        message,
      ));
    }
  }
}

function getJsxExpression(tagSource, attributeName) {
  const attributeMatch = new RegExp(`\\b${attributeName}\\s*=\\s*\\{`, "u").exec(tagSource);
  if (!attributeMatch) {
    return undefined;
  }

  const start = attributeMatch.index + attributeMatch[0].lastIndexOf("{");
  let depth = 0;
  let quote;
  let escaped = false;

  for (let index = start; index < tagSource.length; index += 1) {
    const character = tagSource[index];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = undefined;
      }
      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        return tagSource.slice(start + 1, index);
      }
    }
  }

  return undefined;
}

function collectBoxLayoutViolations(violations, relativePath, source) {
  const boxAttributePattern = /(?<![-\w])(?:display|flex[a-zA-Z0-9_-]*)(?![-\w])(?=\s*(?:=|\/?>))/g;
  const boxSxLayoutPattern = /(?<![-\w])(?:["']?(?:display|flex[a-zA-Z0-9_-]*)["']?)\s*:/g;

  for (const boxMatch of collectJsxOpeningTags(source).filter((tag) => /^<Box\b/u.test(tag.source))) {
    for (const attributeMatch of boxMatch.source.matchAll(boxAttributePattern)) {
      violations.push(createViolation(
        relativePath,
        source,
        boxMatch.index + attributeMatch.index,
        "box-layout",
        "Box layout props are prohibited. Use Grid for layout.",
      ));
    }

    const sxExpression = getJsxExpression(boxMatch.source, "sx");
    if (sxExpression) {
      for (const layoutMatch of sxExpression.matchAll(boxSxLayoutPattern)) {
        violations.push(createViolation(
          relativePath,
          source,
          boxMatch.index + boxMatch.source.indexOf(sxExpression) + layoutMatch.index,
          "box-layout",
          "Box layout sx is prohibited. Use Grid for layout.",
        ));
      }
    }
  }
}

function isDirectThemeExpression(value) {
  return directThemeExpressionPattern.test(value.trim());
}

function auditSource(relativePath, source) {
  const violations = [];

  collectMuiNamespaceStackViolations(violations, relativePath, source);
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
    /(?<![-\w])(?:["']display["']|display)\s*:\s*["'`](?:flex|grid)["'`]/g,
    "layout-display",
    "display: 'flex' or display: 'grid' is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /\bdisplay\s*=\s*(?:["'`](?:flex|grid)["'`]|{\s*["'`](?:flex|grid)["'`]\s*})/g,
    "layout-display",
    "display: 'flex' or display: 'grid' is prohibited. Use Grid for layout.",
  );
  collectPatternViolations(
    violations,
    relativePath,
    source,
    /(?<![-\w])(?:["']?flex[a-zA-Z0-9_-]*["']?)\s*:/g,
    "flex-property",
    "flex layout properties are prohibited. Use Grid sizing and spacing props.",
  );
  collectJsxAttributeViolations(
    violations,
    relativePath,
    source,
    "flex[a-zA-Z0-9_-]*",
    "flex-property",
    "flex layout props are prohibited. Use Grid sizing and spacing props.",
  );
  collectBoxLayoutViolations(violations, relativePath, source);

  for (const match of source.matchAll(customPropertyPattern)) {
    if (!isDirectThemeExpression(match[1])) {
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
      violations.push(createViolation(
        relativePath,
        source,
        match.index,
        "feature-color",
        `Literal feature color ${match[0]} is prohibited. Use a typed MUI theme token.`,
      ));
    }
    for (const match of source.matchAll(colorFunctionPattern)) {
      violations.push(createViolation(
        relativePath,
        source,
        match.index,
        "feature-color",
        `Literal feature color function ${match[0].trim()} is prohibited. Use a typed MUI theme token.`,
      ));
    }
    for (const match of source.matchAll(namedColorPattern)) {
      if (!Array.from(namedColors).some((color) => new RegExp(`\\b${color}\\b`, "iu").test(match[1]))) {
        continue;
      }

      violations.push(createViolation(
        relativePath,
        source,
        match.index,
        "feature-color",
        `Literal feature color ${match[1]} is prohibited. Use a typed MUI theme token.`,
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
  const baselineFile = JSON.parse(await readFile(new URL("./review-ui-baseline.json", import.meta.url), "utf8"));

  if (baselineFile.version !== 1 || !Array.isArray(baselineFile.violations)) {
    throw new Error("UI review baseline must use version 1 and include a violations array.");
  }

  for (const entry of baselineFile.violations) {
    if (
      typeof entry.file !== "string"
      || typeof entry.rule !== "string"
      || !/^[a-f0-9]{64}$/u.test(entry.fingerprint)
      || !Number.isInteger(entry.count)
      || entry.count < 1
    ) {
      throw new Error("UI review baseline contains an invalid violation entry.");
    }
  }

  const newViolations = getUnbaselinedViolations(violations, baselineFile.violations);
  const existingCount = violations.length - newViolations.length;

  if (newViolations.length === 0) {
    console.log(`UI_REVIEW PASS existing=${existingCount} new=0`);
    return;
  }

  console.error(`UI_REVIEW FAIL existing=${existingCount} new=${newViolations.length}`);
  for (const violation of newViolations) {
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
