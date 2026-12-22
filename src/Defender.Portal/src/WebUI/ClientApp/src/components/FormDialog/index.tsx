import type { FormEvent, ReactNode } from "react";
import { type ButtonProps, Dialog, DialogActions, DialogContent, type DialogProps, DialogTitle } from "@mui/material";

import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";

export interface FormDialogProps {
  open: boolean;
  title: ReactNode;
  submitLabel: string;
  cancelLabel: string;
  busy?: boolean;
  submitDisabled?: boolean;
  maxWidth?: DialogProps["maxWidth"];
  actionSx?: ButtonProps["sx"];
  onSubmit: () => void | Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

const FormDialog = ({
  open,
  title,
  submitLabel,
  cancelLabel,
  busy = false,
  submitDisabled = false,
  maxWidth = "sm",
  actionSx,
  onSubmit,
  onClose,
  children,
}: FormDialogProps) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || submitDisabled) return;
    void onSubmit();
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth={maxWidth}>
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>{children}</DialogContent>
        <DialogActions>
          <LockedButton onClick={onClose} disabled={busy} sx={actionSx}>{cancelLabel}</LockedButton>
          <LockedButton type="submit" variant="contained" disabled={busy || submitDisabled} sx={actionSx}>{submitLabel}</LockedButton>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default FormDialog;
