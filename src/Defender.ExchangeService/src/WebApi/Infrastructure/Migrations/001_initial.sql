CREATE TABLE exchange.transfers
(
    code varchar(4) PRIMARY KEY CHECK (code ~ '^[0-9]{4}$'),
    kind text NOT NULL CHECK (kind IN ('Text', 'File')),
    file_name text,
    mode text NOT NULL CHECK (mode IN ('SingleUse', 'MultiUse')),
    payload bytea,
    payload_size integer NOT NULL CHECK (payload_size BETWEEN 0 AND 5000000),
    expires_at timestamptz NOT NULL,
    consumed boolean NOT NULL DEFAULT FALSE,
    created_at timestamptz NOT NULL,
    CHECK (payload IS NULL OR octet_length(payload) = payload_size),
    CHECK ((consumed AND payload IS NULL) OR (NOT consumed AND payload IS NOT NULL)),
    CHECK (expires_at >= created_at + interval '1 minute' AND expires_at <= created_at + interval '60 minutes')
);

CREATE INDEX ix_transfers_expires_at ON exchange.transfers (expires_at);

CREATE TABLE exchange.reservation_counters
(
    singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton),
    reserved_codes integer NOT NULL CHECK (reserved_codes BETWEEN 0 AND 50),
    reserved_bytes bigint NOT NULL CHECK (reserved_bytes BETWEEN 0 AND 67108864)
);

INSERT INTO exchange.reservation_counters (singleton, reserved_codes, reserved_bytes)
VALUES (TRUE, 0, 0);

CREATE TABLE exchange.accepted_hourly_usage
(
    hour_started timestamptz PRIMARY KEY,
    accepted_bytes bigint NOT NULL CHECK (accepted_bytes BETWEEN 0 AND 134217728)
);
