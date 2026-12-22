import { Checkbox, type CheckboxProps } from "@mui/material";

import withLoadingLock from "../withLoadingLock";

export default withLoadingLock<CheckboxProps>(Checkbox);
