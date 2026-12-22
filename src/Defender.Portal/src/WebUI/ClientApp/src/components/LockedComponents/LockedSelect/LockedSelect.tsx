import { Select, type SelectProps } from "@mui/material";

import withLoadingLock from "../withLoadingLock";

export default withLoadingLock<SelectProps>(Select);
