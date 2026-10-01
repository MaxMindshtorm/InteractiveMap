package config

import "testing"

func validEnvironment(t *testing.T) {
	t.Helper()
	for key, value := range map[string]string{
		"DB_HOST": "db", "DB_PORT": "5432", "DB_USER": "map", "DB_PASSWORD": "test-password",
		"DB_NAME": "map", "JWT_SECRET": "Tq9!pX2#vLm7@Rz4$Kc8&nY5*Fh3%Ew6",
		"ADMIN_PASSWORD_FILE": "/run/secrets/admin_passwords.txt", "FLOOR_ASSETS_DIR": "/app/floors",
		"JWT_ISSUER": "map", "JWT_AUDIENCE": "map-admin", "PUBLIC_BASE_URL": "https://example.test",
		"HTTP_READ_HEADER_TIMEOUT": "5s", "HTTP_READ_TIMEOUT": "15s", "HTTP_WRITE_TIMEOUT": "30s", "HTTP_IDLE_TIMEOUT": "60s",
	} {
		t.Setenv(key, value)
	}
	t.Setenv("DEV_MODE", "false")
	t.Setenv("CORS_ORIGINS", "")
}

func TestLoadRejectsUnsafeConfiguration(t *testing.T) {
	for _, tc := range []struct{ key, value string }{
		{"JWT_SECRET", ""}, {"JWT_SECRET", "weak"}, {"JWT_SECRET", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
		{"ADMIN_PASSWORD_FILE", ""}, {"FLOOR_ASSETS_DIR", ""},
		{"PUBLIC_BASE_URL", "http://example.test"}, {"PUBLIC_BASE_URL", "not-a-url"},
		{"DB_PORT", "0"}, {"HTTP_READ_TIMEOUT", "0s"},
	} {
		t.Run(tc.key+tc.value, func(t *testing.T) {
			validEnvironment(t)
			t.Setenv(tc.key, tc.value)
			if _, err := Load(); err == nil {
				t.Fatal("expected configuration error")
			}
		})
	}
	validEnvironment(t)
	if _, err := Load(); err != nil {
		t.Fatal(err)
	}
}
