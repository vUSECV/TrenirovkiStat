package org.example.trenirovkistat.backup;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "workout_history_backups")
public class HistoryBackup {

    @Id
    @Column(name = "owner_id")
    private String owner;

    @Column(nullable = false)
    private long revision;

    @Column(nullable = false, columnDefinition = "text")
    private String workouts;

    protected HistoryBackup() {
    }

    public long getRevision() {
        return revision;
    }

    public String getWorkouts() {
        return workouts;
    }
}
