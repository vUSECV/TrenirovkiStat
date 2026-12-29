package org.example.trenirovkistat.backup;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface HistoryBackupRepository extends JpaRepository<HistoryBackup, String> {

    @Modifying
    @Query(value = """
            INSERT INTO workout_history_backups (owner_id, revision, workouts) VALUES (:owner, 1, :workouts)
            ON CONFLICT (owner_id) DO NOTHING
            """, nativeQuery = true)
    int createBackup(@Param("owner") String owner, @Param("workouts") String workouts);

    @Modifying
    @Query(value = """
            UPDATE workout_history_backups SET revision = revision + 1, workouts = :workouts
            WHERE owner_id = :owner AND revision = :revision
            """, nativeQuery = true)
    int replaceBackup(@Param("owner") String owner, @Param("revision") long revision, @Param("workouts") String workouts);
}
