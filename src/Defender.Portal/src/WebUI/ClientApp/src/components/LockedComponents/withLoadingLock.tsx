import type { ComponentType } from "react";
import { useSelector } from "react-redux";

export interface LoadingLockProps {
  isLoading?: boolean;
  dispatch?: unknown;
}

interface LoadingState {
  loading: { loading: boolean };
}

const withLoadingLock = <Props extends { disabled?: boolean }>(Component: ComponentType<Props>) => {
  const LoadingLocked = ({ isLoading, dispatch, disabled, ...otherProps }: Props & LoadingLockProps) => {
    const appLoading = useSelector((state: LoadingState) => state.loading.loading);

    return <Component {...(otherProps as unknown as Props)} disabled={appLoading || disabled} />;
  };

  return LoadingLocked;
};

export default withLoadingLock;
