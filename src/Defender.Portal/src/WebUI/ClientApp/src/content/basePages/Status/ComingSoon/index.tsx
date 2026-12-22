import { Box, Typography, Container } from "@mui/material";

import Logo from "src/components/LogoSign";
import StatusPageLayout from "../StatusPageLayout";

function StatusComingSoon() {
  return (
    <StatusPageLayout title="Status - Coming Soon">
      <Container maxWidth="md">
        <Logo />
        <Box
          sx={{ mb: 3 }}>
          <Container maxWidth="xs">
            <Typography variant="h1" sx={{ mt: 4, mb: 2 }}>
              Coming Soon
            </Typography>
            <Typography
              variant="h3"
              sx={{
                color: "text.secondary",
                fontWeight: "normal",
                mb: 4
              }}>
              We're working on implementing the last features before our
              launch!
            </Typography>
          </Container>
          <img
            alt="Coming Soon"
            height={200}
            src="/static/images/status/coming-soon.svg"
          />
        </Box>
      </Container>
    </StatusPageLayout>
  );
}

export default StatusComingSoon;
