import { fireEvent, render, screen } from "@testing-library/react";

const { errorMock, apiCallMock } = vi.hoisted(() => ({
  errorMock: vi.fn(),
  apiCallMock: vi.fn(),
}));

vi.mock("react-redux", () => ({
  connect: () => (component: unknown) => component,
}));

vi.mock("src/appUtils", () => ({
  default: () => ({
    e: errorMock,
    react: { navigate: vi.fn() },
    t: (key: string) => key,
  }),
}));

vi.mock("src/api/APIWrapper/APICallWrapper", () => ({ default: apiCallMock }));
vi.mock("src/services/AuthorizationService", () => ({
  default: { HandleLoginAttempt: vi.fn() },
}));
vi.mock("src/services/LoadingStateService", () => ({
  default: { StartLoading: vi.fn(), FinishLoading: vi.fn() },
}));
vi.mock("src/components/LockedComponents/LockedButton/LockedButton", () => ({
  default: ({
    children,
    fullWidth: _fullWidth,
    variant: _variant,
    sx: _sx,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    fullWidth?: boolean;
    variant?: string;
    sx?: unknown;
  }) => (
    <button {...props}>{children}</button>
  ),
}));

import CreateForm from "./index";

describe("CreateForm native form semantics", () => {
  beforeEach(() => {
    errorMock.mockReset();
    apiCallMock.mockReset();
  });

  test("WhenRendered_ExposesNativeRequiredFieldsAndSubmitButton", () => {
    render(<CreateForm login={vi.fn()} />);

    expect(document.querySelector("form")).not.toBeNull();
    expect(screen.getByRole("textbox", { name: "welcome:email_label" })).toMatchObject({
      required: true,
      name: "email",
    });
    expect(screen.getByRole("textbox", { name: "welcome:nickname_label" })).toMatchObject({
      required: true,
      name: "nickname",
    });
    expect(screen.getByRole("textbox", { name: "welcome:phone_label" }).getAttribute("name")).toBe(
      "phoneNumber",
    );
    expect(document.getElementById("password")).toMatchObject({
      required: true,
      name: "password",
    });
    expect(screen.getByRole("button", { name: "welcome:create" }).getAttribute("type")).toBe(
      "submit",
    );
  });

  test("WhenSubmittedWithEmptyFields_UsesTheExistingLocalizedValidation", () => {
    render(<CreateForm login={vi.fn()} />);

    fireEvent.submit(document.querySelector("form")!);

    expect(errorMock).toHaveBeenCalledWith("EmptyEmail");
    expect(apiCallMock).not.toHaveBeenCalled();
  });
});
