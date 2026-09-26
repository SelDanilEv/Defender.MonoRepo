internal static class MongoReplicaSetInitializer
{
    public const string Command = """
        for attempt in $(seq 1 120); do
          if mongosh --quiet --host mongo --port 27017 \
              --username "$MONGO_INITDB_ROOT_USERNAME" \
              --password "$MONGO_INITDB_ROOT_PASSWORD" \
              --authenticationDatabase admin \
              --eval 'db.adminCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
            break
          fi
          if [ "$attempt" -eq 120 ]; then
            echo "MongoDB did not become reachable within 120 seconds." >&2
            exit 1
          fi
          sleep 1
        done

        mongosh --quiet --host mongo --port 27017 \
            --username "$MONGO_INITDB_ROOT_USERNAME" \
            --password "$MONGO_INITDB_ROOT_PASSWORD" \
            --authenticationDatabase admin \
            --eval '
        const expectedHost = "localhost:27017";
        let initialized = false;

        try {
          rs.status();
          initialized = true;
        } catch (error) {
          if (error.code !== 94) {
            throw error;
          }
        }

        if (!initialized) {
          const result = rs.initiate({
            _id: "rs0",
            members: [{ _id: 0, host: expectedHost }]
          });

          if (result.ok !== 1) {
            throw new Error(`Replica-set initialization failed: ${JSON.stringify(result)}`);
          }
        }

        const expectedMember = { _id: 0, host: expectedHost };

        for (let attempt = 0; attempt < 120; attempt++) {
          const status = rs.status();
          const configuration = rs.conf();

          if (configuration._id !== "rs0" ||
              configuration.members.length !== 1 ||
              configuration.members[0]._id !== expectedMember._id ||
              configuration.members[0].host !== expectedMember.host) {
            throw new Error("Existing MongoDB replica-set configuration does not match local Aspire configuration.");
          }

          if (status.set === "rs0" && status.myState === 1) {
            quit(0);
          }

          sleep(1000);
        }

        throw new Error("MongoDB replica set did not become primary within 120 seconds.");
        '
        """;
}
