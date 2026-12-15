DO $migration$
DECLARE
    constraint_row record;
BEGIN
    FOR constraint_row IN
        SELECT conrelid::regclass AS table_name, conname
        FROM pg_constraint
        WHERE contype = 'c'
          AND (
              (conrelid = 'exchange.transfers'::regclass
                  AND (pg_get_constraintdef(oid) LIKE '%5000000%' OR pg_get_constraintdef(oid) LIKE '%60 minutes%'))
              OR (conrelid = 'exchange.reservation_counters'::regclass
                  AND pg_get_constraintdef(oid) LIKE '%67108864%')
              OR (conrelid = 'exchange.accepted_hourly_usage'::regclass
                  AND pg_get_constraintdef(oid) LIKE '%134217728%')
          )
    LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', constraint_row.table_name, constraint_row.conname);
    END LOOP;
END
$migration$;

ALTER TABLE exchange.transfers
    ADD CONSTRAINT transfers_payload_size_range CHECK (payload_size BETWEEN 0 AND 26214400),
    ADD CONSTRAINT transfers_ttl_range CHECK (expires_at >= created_at + interval '1 minute' AND expires_at <= created_at + interval '24 hours');

ALTER TABLE exchange.reservation_counters
    ADD CONSTRAINT reservation_counters_reserved_bytes_range CHECK (reserved_bytes BETWEEN 0 AND 536870912);

ALTER TABLE exchange.accepted_hourly_usage
    ADD CONSTRAINT accepted_hourly_usage_bytes_range CHECK (accepted_bytes BETWEEN 0 AND 268435456);
