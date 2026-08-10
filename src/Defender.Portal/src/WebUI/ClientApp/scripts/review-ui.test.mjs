import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

async function writeFixture(root, relativePath, source) {
  const filePath = path.join(root, relativePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, source, "utf8");
}

test("auditUi reports prohibited layout and feature color patterns while allowing Grid and theme fixtures", async () => {
  const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), "portal-ui-review-"));
  const sourceRoot = path.join(fixtureRoot, "src");

  try {
    await Promise.all([
      writeFixture(sourceRoot, "content/StackFixture.tsx", 'import { Stack } from "@mui/material";\nexport const StackFixture = Stack;\n'),
      writeFixture(sourceRoot, "content/DeepStackFixture.tsx", 'import Stack from "@mui/material/Stack";\nexport const DeepStackFixture = Stack;\n'),
      writeFixture(sourceRoot, "content/FlexFixture.tsx", 'export const flexStyle = { display: "flex" };\n'),
      writeFixture(sourceRoot, "content/GridFixture.tsx", "export const gridStyle = { display: 'grid' };\n"),
      writeFixture(sourceRoot, "content/ShrinkFixture.tsx", "export const shrinkStyle = { flexShrink: 0 };\n"),
      writeFixture(sourceRoot, "content/ColorFixture.tsx", "export const accent = '#52d017';\n"),
      writeFixture(sourceRoot, "content/CustomPropertyFixture.tsx", "export const accent = { '--portal-accent': '#52d017' };\n"),
      writeFixture(sourceRoot, "content/AllowedGrid.tsx", 'import { Grid } from "@mui/material";\nexport const AllowedGrid = () => <Grid container />;\n'),
      writeFixture(sourceRoot, "content/ThemeCustomProperty.tsx", "export const accent = (theme) => ({ '--portal-accent': theme.palette.primary.main });\n"),
      writeFixture(sourceRoot, "theme/portalTheme.ts", "export const accent = '#52d017';\n"),
      writeFixture(sourceRoot, "content/ColorFixture.test.ts", "export const accent = '#52d017';\n"),
    ]);

    const { auditUi } = await import(pathToFileURL(path.join(process.cwd(), "scripts/review-ui.mjs")).href);
    const violations = await auditUi(sourceRoot);
    const rules = violations.map((violation) => violation.rule);

    assert.deepEqual(rules.sort(), ["css-custom-property", "feature-color", "flex-shrink", "layout-display", "layout-display", "stack-import", "stack-import"].sort());
    assert.equal(violations.some((violation) => violation.message.includes("Stack import")), true);
    assert.equal(violations.some((violation) => violation.message.includes("display: 'flex'")), true);
    assert.equal(violations.some((violation) => violation.message.includes("display: 'grid'")), true);
    assert.equal(violations.some((violation) => violation.message.includes("flexShrink")), true);
    assert.equal(violations.some((violation) => violation.message.includes("#52d017")), true);
    assert.equal(violations.some((violation) => violation.message.includes("CSS custom property")), true);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
});
