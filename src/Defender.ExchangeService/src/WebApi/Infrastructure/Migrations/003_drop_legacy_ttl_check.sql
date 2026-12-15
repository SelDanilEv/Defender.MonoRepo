DO $migration$
DECLARE
    constraint_row record;
BEGIN
    FOR constraint_row IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'exchange.transfers'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%01:00:00%'
    LOOP
        EXECUTE format('ALTER TABLE exchange.transfers DROP CONSTRAINT %I', constraint_row.conname);
    END LOOP;
END
$migration$;
