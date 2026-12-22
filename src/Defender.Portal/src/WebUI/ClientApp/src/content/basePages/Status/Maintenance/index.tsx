import { Box, Typography, Container } from "@mui/material";

import Logo from "src/components/LogoSign";
import StatusPageLayout from "../StatusPageLayout";

function StatusMaintenance() {
  return (
    <StatusPageLayout title="Status - Maintenance">
      <Container maxWidth="md">
        <Logo />
        <Box>
          <Container maxWidth="xs">
            <Typography variant="h2" sx={{ mt: 4, mb: 2 }}>
              The site is currently down for maintenance
            </Typography>
            <Typography
              variant="h3"
              sx={{
                color: "text.secondary",
                fontWeight: "normal",
                mb: 4
              }}>
              We apologize for any inconveniences caused
            </Typography>
          </Container>
          <img
            alt="Maintenance"
            height={250}
            src="/static/images/status/maintenance.svg"
          />
        </Box>
      </Container>
    </StatusPageLayout>
  );
}

export default StatusMaintenance;
