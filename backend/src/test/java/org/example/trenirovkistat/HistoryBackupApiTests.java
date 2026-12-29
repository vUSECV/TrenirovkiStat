package org.example.trenirovkistat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HistoryBackupApiTests {

    private static final String USER = "training-backup-test";
    private static final String PASSWORD = "integration-test-only";
    private static final String PATH = "/api/history-backup";
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final JsonMapper json = JsonMapper.builder().build();

    @LocalServerPort
    private int port;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("TRENSTAT_BACKUP_USERNAME", () -> USER);
        String hash = new BCryptPasswordEncoder().encode(PASSWORD);
        registry.add("TRENSTAT_BACKUP_PASSWORD_HASH", () -> hash);
    }

    @Test
    void requiresLoginAndPreventsOverwritingANewerBackup() throws Exception {
        assertEquals(401, send("GET", PATH, null, null).statusCode());
        assertEquals(401, send("POST", PATH + "/session", null, credentials("wrong")).statusCode());
        var login = send("POST", PATH + "/session", null, credentials(PASSWORD));
        assertEquals(200, login.statusCode());
        assertEquals("no-store", login.headers().firstValue("cache-control").orElseThrow());
        String token = json.readTree(login.body()).get("token").asString();

        var initial = send("GET", PATH, token, null);
        assertEquals(200, initial.statusCode());
        long revision = json.readTree(initial.body()).get("revision").asLong();
        assertEquals(400, send("PUT", PATH, token, "{\"revision\":0,\"workouts\":{}}").statusCode());

        assertEquals(400, send("PUT", PATH, token, "{\"revision\":0,\"workouts\":[{\"name\":\"Training\"}]}").statusCode());
        String snapshot = """
                {"revision":%d,"workouts":[{
                  "name":"Training", "programName":"", "startedAt":1700000000000, "pausedAt":null,
                  "pausedMs":0, "restUntil":null, "completedAt":1700000001000,
                  "exercises":[{"name":"Press","videoUrl":"","catalogKey":"pectorals/press.gif","customKey":null,
                    "libraryName":"Press","libraryVideoUrl":"","sets":[{"weight":"20","reps":"8","done":true}],"previous":[]}]
                }]}
                """.formatted(revision);
        var saved = send("PUT", PATH, token, snapshot);
        assertEquals(200, saved.statusCode());
        assertEquals(revision + 1, json.readTree(saved.body()).get("revision").asLong());
        assertEquals(409, send("PUT", PATH, token, snapshot).statusCode());

        var stored = send("GET", PATH, token, null);
        assertEquals(200, stored.statusCode());
        var data = json.readTree(stored.body());
        assertEquals(revision + 1, data.get("revision").asLong());
        assertTrue(data.get("workouts").isArray());
        assertEquals("Training", data.get("workouts").get(0).get("name").asString());
    }

    private String credentials(String password) {
        return "{\"username\":\"" + USER + "\",\"password\":\"" + password + "\"}";
    }

    private HttpResponse<String> send(String method, String path, String token, String payload) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(10)).header("Accept", "application/json");
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (payload != null) request.header("Content-Type", "application/json");
        return client.send(request.method(method, payload == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(payload)).build(), HttpResponse.BodyHandlers.ofString());
    }
}
