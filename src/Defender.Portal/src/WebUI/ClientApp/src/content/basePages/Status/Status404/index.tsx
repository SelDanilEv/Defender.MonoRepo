import { Box, Typography, Container, Button } from "@mui/material";

import StatusPageLayout from "../StatusPageLayout";

function Status404() {
  return (
    <StatusPageLayout title="Status - 404" offsetTop={24}>
      <Container maxWidth="md">
        <Box>
          <img alt="404" height={180} src="/static/images/status/404.svg" />
          <Typography variant="h2" sx={{ my: 2 }}>
            The page you were looking for doesn't exist.
          </Typography>
          <Typography
            variant="h4"
            sx={{
              color: "text.secondary",
              fontWeight: "normal",
              mb: 4
            }}>
            It's on us, we moved the content to a different page.
          </Typography>
        </Box>
      </Container>
      <Button href="/home" variant="outlined">
        Go to homepage
      </Button>
    </StatusPageLayout>
  );
}

export default Status404;
