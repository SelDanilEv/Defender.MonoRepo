import { TextField, type TextFieldProps } from "@mui/material";

import withLoadingLock from "../withLoadingLock";

export default withLoadingLock<TextFieldProps>(TextField);
