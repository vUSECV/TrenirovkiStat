package org.example.trenirovkistat.config;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import java.security.NoSuchAlgorithmException;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class HistoryBackupSecurity {

    public static final String ISSUER = "trenstat-history-backup";

    @Bean
    SecretKey backupSigningKey() throws NoSuchAlgorithmException {
        KeyGenerator generator = KeyGenerator.getInstance("HmacSHA256");
        generator.init(256);
        return generator.generateKey();
    }

    @Bean
    JwtEncoder backupJwtEncoder(SecretKey backupSigningKey) {
        return NimbusJwtEncoder.withSecretKey(backupSigningKey).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    JwtDecoder backupJwtDecoder(SecretKey backupSigningKey) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(backupSigningKey).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER));
        return decoder;
    }

    @Bean
    @Order(1)
    SecurityFilterChain historyBackupFilterChain(HttpSecurity http, JwtDecoder backupJwtDecoder) throws Exception {
        return http
                .securityMatcher("/api/history-backup", "/api/history-backup/**")
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers(HttpMethod.POST, "/api/history-backup/session").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(resource -> resource.jwt(jwt -> jwt.decoder(backupJwtDecoder)))
                .build();
    }
}
