import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const sharedComponentReplacements = {
  CardHeader: "src/components/TableCardHeader",
  Dialog: "src/components/Dialog, FormDialog or ConfirmDialog",
  TablePagination: "src/components/TablePaginationFooter",
  Tooltip: "src/components/AppTooltip",
};

const restrictedMuiImports = Object.entries(sharedComponentReplacements).flatMap(([name, replacement]) => {
  const message = `Use ${replacement} instead.`;
  return [
    { name: "@mui/material", importNames: [name], message },
    { name: `@mui/material/${name}`, message },
  ];
});

export default tseslint.config(
  {
    ignores: ["build/**", "node_modules/**", "public/**"],
  },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/no-unused-expressions": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-var": "off",
      "prefer-const": "off",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/**", "src/theme/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: restrictedMuiImports }],
    },
  }
);
