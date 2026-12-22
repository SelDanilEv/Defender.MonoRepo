import { Alert, Box, Button, LinearProgress } from "@mui/material";

import { pagePaddingLayout } from "src/components/layouts/pageLayouts";

export interface PageStateProps {
  loading: boolean;
  errorMessage: string;
  retryLabel: string;
  onRetry: () => void;
}

const PageState = ({ loading, errorMessage, retryLabel, onRetry }: PageStateProps) => (
  <Box sx={pagePaddingLayout}>
    {loading ? (
      <LinearProgress />
    ) : (
      <Alert severity="error" action={<Button color="inherit" onClick={() => onRetry()}>{retryLabel}</Button>}>
        {errorMessage}
      </Alert>
    )}
  </Box>
);

export default PageState;
