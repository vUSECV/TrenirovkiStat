package org.example.trenirovkistat.backup;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Service
class HistoryBackupService {

    private final HistoryBackupRepository repository;
    private final JsonMapper json;

    HistoryBackupService(HistoryBackupRepository repository, JsonMapper json) {
        this.repository = repository;
        this.json = json;
    }

    @Transactional(readOnly = true)
    Snapshot read(String owner) {
        return repository.findById(owner)
                .map(backup -> new Snapshot(backup.getRevision(), json.readTree(backup.getWorkouts())))
                .orElseGet(() -> new Snapshot(0, json.createArrayNode()));
    }

    @Transactional
    long save(String owner, long revision, List<BackupWorkout> workouts) {
        String payload = json.writeValueAsString(workouts);
        if (payload.length() > 5_000_000) {
            throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE);
        }

        int changed = revision == 0
                ? repository.createBackup(owner, payload)
                : repository.replaceBackup(owner, revision, payload);
        if (changed != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        return revision + 1;
    }

    record Snapshot(long revision, JsonNode workouts) {}
}
