import { Box, Link, Stack } from "@mui/material";
import { Link as RouterLink } from "react-router";
import React, { useState } from "react";

import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import apiUrls from "src/api/apiUrls";
import useUtils from "src/appUtils";

import AuthPageShell from "../../Components/AuthPageShell";
import StatusLabel from "src/components/Label/StatusLabel";

const Verification = (props: any) => {
  const u = useUtils();

  const Status = {
    Error: "e",
    Pending: "p",
    Success: "s",
  };

  const [verificationStatus, setVerificationStatus]: any = useState(
    Status.Pending
  );

  const checkParameters = async () => {
    const verificationRequest = {};

    u.searchParams.forEach((value, key) => {
      verificationRequest[key] = value;
    });

    if (verificationRequest["code"] && verificationRequest["hash"]) {
      await confirmVerification(verificationRequest);
    } else {
      setVerificationStatus(Status.Error);
    }
  };

  const confirmVerification = async (verificationRequest) => {
    APICallWrapper({
      url: apiUrls.verification.verifyEmail,
      options: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(verificationRequest),
        cache: "default",
      },
      utils: u,
      onSuccess: async (response) => {
        const isVerified = await response.json();

        if (isVerified) {
          setVerificationStatus(Status.Success);
        } else {
          setVerificationStatus(Status.Error);
        }
      },
      onFailure: async (response) => {
        setVerificationStatus(Status.Error);
      },
      showError: true,
    });
  };
  const checkParametersRef = React.useRef(checkParameters);

  React.useEffect(() => {
    void checkParametersRef.current();
  // Query parameters are consumed once when verification page mounts.
  }, []);

  const GetStatus = () => {
    switch (verificationStatus) {
      case Status.Error:
        return (
          <StatusLabel status="error"
            text={u.t("welcome:email_verification_error_label")}
          ></StatusLabel>
        );
      case Status.Success:
        return (
          <StatusLabel status="success"
            text={u.t("welcome:email_verification_success_label")}
          ></StatusLabel>
        );
      default:
        return (
          <StatusLabel status="pending"
            text={u.t("welcome:email_verification_pending_label")}
          ></StatusLabel>
        );
    }
  };

  return (
    <AuthPageShell
      title={u.t("welcome:verify_email_title")}
      description={u.t("welcome:verify_email_description")}
    >
      <Stack spacing={4} sx={{
        alignItems: "stretch"
      }}>
        <Box sx={{
          textAlign: "center"
        }}>{GetStatus()}</Box>
        <Box sx={{
          textAlign: "center"
        }}>
          <Link component={RouterLink} to="/welcome/login" sx={{
            fontWeight: 700
          }}>
            {u.t("welcome:back_to_login_page")}
          </Link>
        </Box>
      </Stack>
    </AuthPageShell>
  );
};

export default Verification;
