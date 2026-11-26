import { alpha, Box, InputBase, Typography } from "@mui/material";
import type { KeyboardEvent } from "react";
import { connect } from "react-redux";
import { useEffect, useState } from "react";

import LockedChipListProps from "./LockedChipListProps";
import TagChip from "src/components/TagChip";
import { sortTags } from "src/helpers/tags";

const LockedChipList = ({
  isLoading,
  dispatch,
  initialChips: chips,
  onChange,
  splitOnWhitespace = false,
  ...restProps
}: LockedChipListProps) => {
  const [chipData, setChipData] = useState<string[]>(chips ?? []);
  const [inputValue, setInputValue] = useState<string>("");

  const commitChips = (next: string[]) => {
    setChipData(next);
    onChange?.(sortTags(next));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key !== "Enter" || inputValue.trim() === "") return;

    event.preventDefault();
    const newChips = splitOnWhitespace
      ? inputValue.trim().split(/\s+/)
      : [inputValue.trim()];
    const nextChips = newChips.reduce(
      (chips, chip) => chips.includes(chip) ? chips : [...chips, chip],
      chipData,
    );

    if (nextChips.length > chipData.length) {
      commitChips(nextChips);
    }
    setInputValue("");
  };

  const handleDelete = (chipToDelete: string) => () => {
    commitChips(chipData.filter((chip) => chip !== chipToDelete));
  };

  useEffect(() => {
    setChipData(chips ?? []);
  }, [chips]);

  const {
    disabled,
    label,
    helperText,
    placeholder,
    fullWidth,
    sx,
    variant,
    slotProps,
    ...inputProps
  } = restProps;

  return (
    <Box
      sx={[
        {
          width: fullWidth ? "100%" : "auto",
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {label && (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            display: "block",
            mb: 0.75,
            textTransform: "none"
          }}>
          {label}
        </Typography>
      )}
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "center",
          alignContent: "center",
          flexWrap: "wrap",
          gap: 0.75,
          width: "100%",
          minHeight: 38,
          py: variant === "standard" ? 0.25 : 0.5,
          pb: variant === "standard" ? 0.5 : 0.75,
          px: variant === "standard" ? 0 : 1,
          borderBottom: variant === "standard"
            ? `1px solid ${alpha(theme.palette.text.primary, 0.35)}`
            : undefined,
          borderRadius: variant === "outlined" ? 1 : 0,
          border: variant === "outlined"
            ? `1px solid ${alpha(theme.palette.text.primary, 0.23)}`
            : undefined,
          "&:focus-within": {
            borderColor: theme.palette.primary.main,
          },
        })}
      >
        {sortTags(chipData).map((chip, index) => (
          <TagChip
            disabled={isLoading || disabled}
            key={`${chip}-${index}`}
            label={chip}
            onDelete={handleDelete(chip)}
          />
        ))}
        <InputBase
          {...(inputProps as any)}
          slotProps={{
            input: { ...slotProps?.input, ...slotProps?.htmlInput },
          }}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading || disabled}
          placeholder={placeholder}
          sx={{
            flex: "1 1 120px",
            minWidth: 96,
            "& input": {
              p: 0,
              height: "auto",
              lineHeight: 1.4,
            },
          }}
        />
      </Box>
      {helperText && (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            mt: 0.75
          }}>
          {helperText}
        </Typography>
      )}
    </Box>
  );
};

const mapStateToProps = (state: any) => {
  return {
    isLoading: state.loading.loading,
  };
};

export default connect(mapStateToProps)(LockedChipList);
