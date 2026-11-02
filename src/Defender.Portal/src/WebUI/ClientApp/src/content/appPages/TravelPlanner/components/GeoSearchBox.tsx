import { useEffect, useState } from "react";
import { Autocomplete, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { GeoSearchResult } from "src/api/travelItinerary";

export const GEO_SEARCH_DEBOUNCE_MS = 300;
export const GEO_SEARCH_MIN_LENGTH = 2;

export interface GeoSearchBoxProps {
  search: (query: string, signal: AbortSignal) => Promise<GeoSearchResult[]>;
  onSelect: (result: GeoSearchResult) => void;
  disabled?: boolean;
}

const optionLabel = (result: GeoSearchResult) => result.label ?? result.name;

export const GeoSearchBox = ({ search, onSelect, disabled }: GeoSearchBoxProps) => {
  const { t } = useTranslation();
  const [input, setInput] = useState("");
  const [options, setOptions] = useState<GeoSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const query = input.trim();
    if (query.length < GEO_SEARCH_MIN_LENGTH) {
      setOptions([]);
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await search(query, controller.signal);
        if (controller.signal.aborted) return;
        setOptions(results);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) {
          setOptions([]);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, GEO_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, search]);

  return (
    <Autocomplete<GeoSearchResult>
      fullWidth
      disabled={disabled}
      options={options}
      loading={loading}
      value={null}
      inputValue={input}
      filterOptions={(all) => all}
      getOptionLabel={optionLabel}
      isOptionEqualToValue={(a, b) => a.location.lat === b.location.lat && a.location.lng === b.location.lng && a.name === b.name}
      onInputChange={(_, value, reason) => setInput(reason === "reset" ? "" : value)}
      onChange={(_, result) => { if (result) onSelect(result); }}
      noOptionsText={failed ? t("travelPlanner:search.failed") : t("travelPlanner:search.noResults")}
      loadingText={t("travelPlanner:search.loading")}
      renderInput={(params) => (
        <TextField {...params} fullWidth size="small" label={t("travelPlanner:search.label")} placeholder={t("travelPlanner:search.placeholder")} />
      )}
    />
  );
};
