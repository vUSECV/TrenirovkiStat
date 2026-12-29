package org.example.trenirovkistat.backup;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;

record BackupWorkout(
        @NotNull String name,
        @NotNull String programName,
        @NotNull @PositiveOrZero Long startedAt,
        @PositiveOrZero Long pausedAt,
        @NotNull @PositiveOrZero Long pausedMs,
        @PositiveOrZero Long restUntil,
        @NotNull @PositiveOrZero Long completedAt,
        @NotEmpty List<@NotNull @Valid Exercise> exercises
) {
    record Exercise(
            @NotNull String name,
            @NotNull String videoUrl,
            @NotEmpty List<@NotNull @Valid Set> sets,
            @NotNull List<@NotNull @Valid Set> previous,
            String catalogKey,
            @Pattern(regexp = "[0-9a-f]{32}") String customKey,
            @NotNull String libraryName,
            @NotNull String libraryVideoUrl
    ) {
        @AssertTrue
        @com.fasterxml.jackson.annotation.JsonIgnore
        public boolean isIdentityValid() {
            return catalogKey == null ? customKey != null : !catalogKey.isBlank() && customKey == null;
        }
    }

    record Set(@NotNull String weight, @NotNull String reps, @NotNull Boolean done) {}
}
