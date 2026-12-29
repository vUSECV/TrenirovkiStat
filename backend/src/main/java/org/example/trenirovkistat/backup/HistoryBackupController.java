package org.example.trenirovkistat.backup;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.Instant;
import java.util.List;

import org.example.trenirovkistat.config.HistoryBackupSecurity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/history-backup")
class HistoryBackupController {

    private final HistoryBackupService service;
    private final JwtEncoder encoder;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder();
    private final String username;
    private final String passwordHash;

    HistoryBackupController(HistoryBackupService service, JwtEncoder encoder,
            @Value("${TRENSTAT_BACKUP_USERNAME:}") String username,
            @Value("${TRENSTAT_BACKUP_PASSWORD_HASH:}") String passwordHash) {
        this.service = service;
        this.encoder = encoder;
        this.username = username;
        this.passwordHash = passwordHash;
    }

    @PostMapping("/session")
    ResponseEntity<Session> login(@Valid @RequestBody Credentials credentials) {
        if (username.isBlank() || passwordHash.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        if (!username.equals(credentials.username())
                || credentials.password().getBytes(StandardCharsets.UTF_8).length > 72
                || !passwords.matches(credentials.password(), passwordHash)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(HistoryBackupSecurity.ISSUER)
                .subject(username)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(1800))
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return noStore(new Session(token));
    }

    @GetMapping
    ResponseEntity<HistoryBackupService.Snapshot> read(Principal principal) {
        return noStore(service.read(principal.getName()));
    }

    @PutMapping
    ResponseEntity<Revision> save(Principal principal, @Valid @RequestBody BackupData data) {
        return noStore(new Revision(service.save(principal.getName(), data.revision(), data.workouts())));
    }

    private <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    record Credentials(@NotBlank @Size(max = 100) String username, @NotBlank @Size(max = 72) String password) {}
    record Session(String token) {}
    record BackupData(
            @NotNull @PositiveOrZero @Max(9007199254740990L) Long revision,
            @NotEmpty List<@NotNull @Valid BackupWorkout> workouts
    ) {}
    record Revision(long revision) {}
}
