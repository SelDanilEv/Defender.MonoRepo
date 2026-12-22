import { toast } from "react-toastify";

import toastOptions from "./toastOptions";

const SuccessToast = async (message: string) => {
  return toast.success(message, toastOptions(3000));
};

export default SuccessToast;
