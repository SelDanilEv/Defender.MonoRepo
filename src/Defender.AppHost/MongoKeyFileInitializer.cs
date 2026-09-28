internal static class MongoKeyFileInitializer
{
    public const string ResourceName = "mongo-keyfile-init";
    public const string VolumeName = "defender-aspire-mongo-keyfile-v3";
    public const string VolumePath = "/run/secrets";
    public const string KeyFilePath = "/run/secrets/mongo-keyfile";

    public const string Command = """
        set -eu

        key_file=/run/secrets/mongo-keyfile

        if [ -L "$key_file" ]; then
          echo "MongoDB key file path must not be a symbolic link." >&2
          exit 1
        fi

        if [ ! -e "$key_file" ]; then
          umask 077
          head -c 512 /dev/urandom | base64 | tr -d '\n' > "$key_file"
        fi

        if [ ! -f "$key_file" ]; then
          echo "MongoDB key file is not a regular file." >&2
          exit 1
        fi

        chown 999:999 "$key_file"
        chmod 0400 "$key_file"

        owner=$(stat -c '%u:%g' "$key_file")
        mode=$(stat -c '%a' "$key_file")
        length=$(wc -c < "$key_file" | tr -d '[:space:]')

        case "$length" in
          ''|*[!0-9]*)
            echo "MongoDB key file length is invalid." >&2
            exit 1
            ;;
        esac

        if [ "$owner" != "999:999" ] || [ "$mode" != "400" ] || [ "$length" -lt 6 ] || [ "$length" -gt 1024 ]; then
          printf 'MongoDB key file metadata invalid (owner %s, mode %s, bytes %s).\n' "$owner" "$mode" "$length" >&2
          exit 1
        fi

        printf 'MongoDB key file validated (owner %s, mode %s, bytes %s).\n' "$owner" "$mode" "$length"
        """;
}
