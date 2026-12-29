package org.example.trenirovkistat.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(info = @Info(
        title = "TrenirovkiStat API",
        version = "0.0.1",
        description = "API приложения для тренировок в зале"
))
public class OpenApiConfig {
}
