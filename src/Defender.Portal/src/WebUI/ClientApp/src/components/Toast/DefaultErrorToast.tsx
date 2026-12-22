import { toast } from "react-toastify";

import toastOptions from "./toastOptions";

const ErrorToast = async (message: string) => {
  return toast.error(message, toastOptions(5000));
};

export default ErrorToast;
