import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import * as reviewUi from "./review-ui.mjs";

test("getUnbaselinedViolations allows existing findings and rejects new occurrences", () => {
  const existing = {
    file: "content/Feature.tsx",
    fingerprint: "existing-source-line",
    rule: "stack-import",
  };
  const newOccurrence = {
    file: "content/Feature.tsx",
    fingerprint: "new-source-line",
    rule: "stack-import",
  };
  const baseline = [{ ...existing, count: 1 }];

  assert.deepEqual(reviewUi.getUnbaselinedViolations([existing], baseline), []);
  assert.deepEqual(reviewUi.getUnbaselinedViolations([existing, newOccurrence], baseline), [newOccurrence]);
  assert.deepEqual(reviewUi.getUnbaselinedViolations([existing, existing], baseline), [existing]);
});

test("auditUi rejects Stack accessed through MUI namespace imports without matching lookalikes", async () => {
  const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), "portal-ui-review-"));
  const sourceRoot = path.join(fixtureRoot, "src");

  try {
    await Promise.all([
      writeFixture(sourceRoot, "content/MuiNamespaceStack.tsx", [
        "import * as Mui from '@mui/material';",
        "export const Stack = Mui.Stack;",
        "const memberText = 'Mui.Stack';",
        "// Mui.Stack",
        "export const values = [Stack, memberText];",
      ].join("\n")),
      writeFixture(sourceRoot, "content/OtherNamespaceStack.tsx", "import * as Other from '@mui/icons-material';\nexport const Stack = Other.Stack;\n"),
      writeFixture(sourceRoot, "content/NamespaceImportLookalikes.tsx", [
        "const importText = \"import * as Mui from '@mui/material';\";",
        "const memberText = 'Mui.Stack';",
        "// import * as Mui from '@mui/material';",
        "// Mui.Stack",
        "export const values = [importText, memberText];",
      ].join("\n")),
    ]);

    const violations = await reviewUi.auditUi(sourceRoot);

    assert.deepEqual(rulesFor(violations, "MuiNamespaceStack.tsx"), ["stack-import"]);
    assert.deepEqual(rulesFor(violations, "OtherNamespaceStack.tsx"), []);
    assert.deepEqual(rulesFor(violations, "NamespaceImportLookalikes.tsx"), []);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
});

async function writeFixture(root, relativePath, source) {
  const filePath = path.join(root, relativePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, source, "utf8");
}

function rulesFor(violations, file) {
  return violations
    .filter((violation) => violation.file === `content/${file}`)
    .map((violation) => violation.rule)
    .sort();
}

test("auditUi rejects every prohibited layout, Box, custom-property, and feature color form", async () => {
  const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), "portal-ui-review-"));
  const sourceRoot = path.join(fixtureRoot, "src");

  try {
    await Promise.all([
      writeFixture(sourceRoot, "content/StackFixture.tsx", 'import { Stack } from "@mui/material";\nexport const StackFixture = Stack;\n'),
      writeFixture(sourceRoot, "content/DeepStackFixture.tsx", 'import Stack from "@mui/material/Stack";\nexport const DeepStackFixture = Stack;\n'),
      writeFixture(sourceRoot, "content/ObjectDisplayFixture.tsx", 'export const style = { display: "flex", "display": \'grid\' };\n'),
      writeFixture(sourceRoot, "content/TemplateDisplayFixture.tsx", "export const style = { display: `flex` };\n"),
      writeFixture(sourceRoot, "content/JsxDisplayFixture.tsx", 'export const View = () => <Grid display="flex" />;\n'),
      writeFixture(sourceRoot, "content/JsxStringExpressionDisplayFixture.tsx", 'export const View = () => <Grid display={"grid"} />;\n'),
      writeFixture(sourceRoot, "content/JsxExpressionDisplayFixture.tsx", "export const View = () => <Grid display={`grid`} />;\n"),
      writeFixture(sourceRoot, "content/FlexPropertiesFixture.tsx", "export const style = { flex: 1, flexGrow: 1, flexBasis: 0, flexDirection: 'column' };\nexport const View = () => <Grid flex={1} flexGrow={1} flexBasis={0} flexDirection=\"row\" />;\n"),
      writeFixture(sourceRoot, "content/JsxBooleanFlexFixture.tsx", "export const View = () => <Grid flexGrow />;\n"),
      writeFixture(sourceRoot, "content/BoxLayoutFixture.tsx", 'export const View = () => <Box display="block" flexGrow={1} sx={{ display: "flex", flexDirection: "column" }} />;\n'),
      writeFixture(sourceRoot, "content/BoxCallbackSxFixture.tsx", 'export const View = () => <Box sx={(theme) => ({ display: "flex", flexDirection: theme.direction })} />;\n'),
      writeFixture(sourceRoot, "content/RawCustomPropertyFixture.tsx", "export const style = { '--portal-accent': '#52d017' };\n"),
      writeFixture(sourceRoot, "content/ComputedThemeCustomPropertyFixture.tsx", "export const style = (theme) => ({ '--portal-accent': theme.palette.primary.main ?? getFallback() });\n"),
      writeFixture(sourceRoot, "content/CustomPropertyWithColorFixture.tsx", "export const style = (theme) => ({ '--portal-accent': theme.palette.primary.main, color: '#52d017' });\n"),
      writeFixture(sourceRoot, "content/ColorFormsFixture.tsx", "export const style = { color: '#abc', backgroundColor: 'rgb(1, 2, 3)', borderColor: 'rgba(1, 2, 3, 0.5)', outlineColor: 'hsl(0 0% 0%)', fill: 'hsla(0, 0%, 0%, 0.5)', stroke: 'red', boxShadow: 'color(display-p3 1 0 0)', textShadow: 'rebeccapurple' };\n"),
      writeFixture(sourceRoot, "content/NamedVisualColorFixture.tsx", "export const style = { background: 'red', border: 'green', outline: 'blue' };\n"),
      writeFixture(sourceRoot, "content/NamedVisualColorShorthandFixture.tsx", "export const style = { background: 'red no-repeat', border: '1px solid green', outline: 'blue dotted' };\n"),
      writeFixture(sourceRoot, "content/BoxAriaLabelFixture.tsx", 'export const View = () => <Box aria-label="display: flex" sx={{ color: theme.palette.text.primary }} />;\n'),
      writeFixture(sourceRoot, "content/AllowedGrid.tsx", 'import { Grid } from "@mui/material";\nexport const AllowedGrid = () => <Grid container />;\n'),
      writeFixture(sourceRoot, "content/AllowedBox.tsx", 'export const AllowedBox = () => <Box component="section" position="absolute" />;\n'),
      writeFixture(sourceRoot, "content/ThemeCustomProperty.tsx", "export const style = (theme) => ({ '--portal-accent': theme.palette.primary.main });\n"),
      writeFixture(sourceRoot, "theme/portalTheme.ts", "export const accent = '#52d017';\n"),
      writeFixture(sourceRoot, "content/ColorFixture.test.ts", "export const accent = '#52d017';\n"),
    ]);

    const { auditUi } = await import(pathToFileURL(path.join(process.cwd(), "scripts/review-ui.mjs")).href);
    const violations = await auditUi(sourceRoot);

    assert.deepEqual(rulesFor(violations, "StackFixture.tsx"), ["stack-import"]);
    assert.deepEqual(rulesFor(violations, "DeepStackFixture.tsx"), ["stack-import"]);
    assert.deepEqual(rulesFor(violations, "ObjectDisplayFixture.tsx"), ["layout-display", "layout-display"]);
    assert.deepEqual(rulesFor(violations, "TemplateDisplayFixture.tsx"), ["layout-display"]);
    assert.deepEqual(rulesFor(violations, "JsxDisplayFixture.tsx"), ["layout-display"]);
    assert.deepEqual(rulesFor(violations, "JsxStringExpressionDisplayFixture.tsx"), ["layout-display"]);
    assert.deepEqual(rulesFor(violations, "JsxExpressionDisplayFixture.tsx"), ["layout-display"]);
    assert.deepEqual(rulesFor(violations, "FlexPropertiesFixture.tsx"), Array(8).fill("flex-property"));
    assert.deepEqual(rulesFor(violations, "JsxBooleanFlexFixture.tsx"), ["flex-property"]);
    assert.deepEqual(rulesFor(violations, "BoxLayoutFixture.tsx"), ["box-layout", "box-layout", "box-layout", "box-layout", "flex-property", "flex-property", "layout-display"]);
    assert.deepEqual(rulesFor(violations, "BoxCallbackSxFixture.tsx"), ["box-layout", "box-layout", "flex-property", "layout-display"]);
    assert.deepEqual(rulesFor(violations, "RawCustomPropertyFixture.tsx"), ["css-custom-property", "feature-color"]);
    assert.deepEqual(rulesFor(violations, "ComputedThemeCustomPropertyFixture.tsx"), ["css-custom-property"]);
    assert.deepEqual(rulesFor(violations, "CustomPropertyWithColorFixture.tsx"), ["feature-color"]);
    assert.deepEqual(rulesFor(violations, "ColorFormsFixture.tsx"), Array(8).fill("feature-color"));
    assert.deepEqual(rulesFor(violations, "NamedVisualColorFixture.tsx"), Array(3).fill("feature-color"));
    assert.deepEqual(rulesFor(violations, "NamedVisualColorShorthandFixture.tsx"), Array(3).fill("feature-color"));
    assert.deepEqual(rulesFor(violations, "BoxAriaLabelFixture.tsx"), []);
    assert.deepEqual(rulesFor(violations, "AllowedGrid.tsx"), []);
    assert.deepEqual(rulesFor(violations, "AllowedBox.tsx"), []);
    assert.deepEqual(rulesFor(violations, "ThemeCustomProperty.tsx"), []);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
});
