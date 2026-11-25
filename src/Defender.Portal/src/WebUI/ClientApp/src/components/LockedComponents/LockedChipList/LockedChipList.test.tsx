import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import LockedChipList from "./LockedChipList";

const loadingReducer = (state = { loading: false }, _action: unknown) => state;

const wrap = (ui: React.ReactElement) => {
  const store = configureStore({ reducer: { loading: loadingReducer } });
  return (
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{ui}</ThemeProvider>
    </Provider>
  );
};

const chipLabels = () =>
  Array.from(document.querySelectorAll(".MuiChip-label")).map(
    (node) => node.textContent,
  );

describe("LockedChipList", () => {
  it("does not call onChange on mount", () => {
    const onChange = vi.fn();
    render(wrap(<LockedChipList initialChips={["b", "a"]} onChange={onChange} />));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not call onChange when parent rerenders with a new callback", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(
      wrap(<LockedChipList initialChips={["a"]} onChange={first} />),
    );

    rerender(wrap(<LockedChipList initialChips={["a"]} onChange={second} />));

    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it("calls onChange once with sorted list when Enter adds a tag", () => {
    const onChange = vi.fn();
    render(wrap(<LockedChipList initialChips={["b", "c"]} onChange={onChange} />));

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("calls onChange with remaining tags when a chip is deleted", () => {
    const onChange = vi.fn();
    render(wrap(<LockedChipList initialChips={["a", "b"]} onChange={onChange} />));

    const deleteIcon = document.querySelector(".MuiChip-deleteIcon") as Element;
    fireEvent.click(deleteIcon);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["b"]);
  });

  it("renders chips in sorted order", () => {
    render(wrap(<LockedChipList initialChips={["b", "A", "_x"]} />));

    expect(chipLabels()).toEqual(["A", "b", "_x"]);
  });

  it("resyncs chips when initialChips changes", () => {
    const { rerender } = render(wrap(<LockedChipList initialChips={["a"]} />));

    rerender(wrap(<LockedChipList initialChips={["z", "y"]} />));

    expect(chipLabels()).toEqual(["y", "z"]);
  });

  it("applies htmlInput slot props to the input and keeps caller input props", () => {
    render(
      wrap(
        <LockedChipList
          initialChips={[]}
          slotProps={{
            input: { id: "chip-input" },
            htmlInput: { "aria-label": "tags" },
          }}
        />,
      ),
    );

    const input = screen.getByLabelText("tags");
    expect(input.id).toBe("chip-input");
  });
});
