import { Box, Typography, Container, Button } from "@mui/material";

import StatusPageLayout from "../StatusPageLayout";

function Status500() {
  return (
    <StatusPageLayout title="Status - 500" offsetTop={100}>
      <Container maxWidth="sm">
        <Box>
          <img
            alt="500"
            height={260}
            src="/static/images/status/500.svg"
          />
          <Typography variant="h2" sx={{ my: 2 }}>
            There was an error, please try again later
          </Typography>
          <Typography
            variant="h4"
            sx={{
              color: "text.secondary",
              fontWeight: "normal",
              mb: 4
            }}>
            The server encountered an internal error and was not able to
            complete your request
          </Typography>
          <Button href="/" variant="contained" sx={{ ml: 1 }}>
            Go back
          </Button>
        </Box>
      </Container>
    </StatusPageLayout>
  );
}

export default Status500;
