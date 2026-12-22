import type { ElementType } from "react";
import { Button, type ButtonProps } from "@mui/material";

import withLoadingLock from "../withLoadingLock";

export default withLoadingLock<ButtonProps & { component?: ElementType; to?: string }>(Button);
